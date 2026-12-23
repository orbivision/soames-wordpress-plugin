<?php
/**
 * Drag-to-reorder for Knowledge Base (docs CPT) articles (ORBI-38).
 *
 * The docs CPT already supports `page-attributes` (a per-article "Order" field)
 * and the Astro theme already renders /docs/ in menu_order via buildDocTree().
 * This file only adds the admin UX for *setting* that order: drag-and-drop on the
 * Knowledge Base list screen plus a sortable "Order" column.
 *
 * Dragging reorders within an article's existing parent group; it does NOT
 * re-parent (that stays in the "Parent Article" dropdown). A reorder writes
 * menu_order directly and schedules a single (debounced) Netlify rebuild so the
 * live /docs/ grid picks up the new order.
 */

defined( 'ABSPATH' ) || exit;

// ── Enqueue the sortable script on the Knowledge Base list screen only ─────────

add_action( 'admin_enqueue_scripts', function ( $hook ) {
	if ( 'edit.php' !== $hook ) {
		return;
	}
	$screen = get_current_screen();
	if ( ! $screen || 'docs' !== $screen->post_type || ! current_user_can( 'edit_others_posts' ) ) {
		return;
	}
	wp_enqueue_style(
		'soames-docs-ordering',
		SOAMES_PLUGIN_URL . 'assets/docs-ordering.css',
		[ 'dashicons' ],
		soames_asset_version( 'assets/docs-ordering.css' )
	);
	wp_enqueue_script(
		'soames-docs-ordering',
		SOAMES_PLUGIN_URL . 'assets/docs-ordering.js',
		[ 'jquery', 'jquery-ui-sortable' ], // jquery-ui-sortable ships with WP core
		soames_asset_version( 'assets/docs-ordering.js' ),
		true
	);
	wp_localize_script( 'soames-docs-ordering', 'SoamesDocsOrder', [
		'ajaxUrl'  => admin_url( 'admin-ajax.php' ),
		'nonce'    => wp_create_nonce( 'soames_reorder_docs' ),
		'filtered' => is_search() || is_date() || is_author() || is_paged()
			|| ! empty( $_GET['orderby'] ) || ! empty( $_GET['order'] )
			|| ( ! empty( $_GET['post_status'] ) && 'all' !== $_GET['post_status'] ),
		'total'    => count( soames_orderable_docs() ),
	] );
} );

// Use the same statuses as the All view. Verify membership again on save so a
// stale page or a partial request cannot renumber only part of a sibling group.
function soames_orderable_docs( $parent = null ) {
	return get_posts( [
		'post_type'      => 'docs',
		'post_status'    => get_post_stati( [ 'show_in_admin_all_list' => true ] ),
		'post_parent'    => $parent,
		'posts_per_page' => -1,
		'fields'         => 'ids',
		'orderby'        => 'none',
	] );
}

// ── Persist a new order (AJAX) ─────────────────────────────────────────────────

add_action( 'wp_ajax_soames_reorder_docs', function () {
	check_ajax_referer( 'soames_reorder_docs', 'nonce' );

	if ( ! current_user_can( 'edit_others_posts' ) ) {
		wp_send_json_error( 'forbidden', 403 );
	}

	$order  = isset( $_POST['order'] ) && is_array( $_POST['order'] ) ? wp_unslash( $_POST['order'] ) : [];
	$parent = isset( $_POST['parent'] ) ? $_POST['parent'] : '';
	if ( ! $order || ! is_string( $parent ) || ! ctype_digit( $parent ) ) {
		wp_send_json_error( 'invalid_order', 400 );
	}
	foreach ( $order as $id ) {
		if ( ! is_string( $id ) || ! ctype_digit( $id ) ) {
			wp_send_json_error( 'invalid_order', 400 );
		}
	}
	$parent = (int) $parent;
	$order  = array_values( array_map( 'intval', $order ) );
	$ids    = soames_orderable_docs( $parent );
	if ( count( $order ) !== count( $ids ) || array_diff( $ids, $order ) ) {
		wp_send_json_error( 'refresh_required', 409 );
	}
	foreach ( $order as $id ) {
		if ( ! current_user_can( 'edit_post', $id ) ) {
			wp_send_json_error( 'forbidden', 403 );
		}
	}

	// One statement avoids partially renumbering the group if a write fails.
	// FIELD returns a one-based position in the supplied ID list.
	global $wpdb;
	$slots = implode( ',', array_fill( 0, count( $order ), '%d' ) );
	$sql   = $wpdb->prepare(
		"UPDATE {$wpdb->posts} SET menu_order = FIELD(ID, $slots) - 1
		 WHERE post_type = 'docs' AND post_parent = %d AND ID IN ($slots)",
		array_merge( $order, [ $parent ], $order )
	);
	if ( false === $wpdb->query( $sql ) ) {
		wp_send_json_error( 'save_failed', 500 );
	}
	foreach ( $order as $id ) {
		clean_post_cache( $id );
	}

	// Reordering changes the live /docs/ ordering — schedule one (debounced) build.
	if ( function_exists( 'soames_schedule_build' ) ) {
		soames_schedule_build();
	}

	wp_send_json_success();
} );

// ── "Order" column on the Knowledge Base list screen ───────────────────────────

add_filter( 'manage_docs_posts_columns', function ( $columns ) {
	$out = [];
	foreach ( $columns as $key => $label ) {
		$out[ $key ] = $label;
		if ( 'title' === $key ) {
			$out['menu_order'] = 'Order';
		}
	}
	// Fallback if there's no title column for some reason.
	if ( ! isset( $out['menu_order'] ) ) {
		$out['menu_order'] = 'Order';
	}
	return $out;
} );

add_action( 'manage_docs_posts_custom_column', function ( $column, $post_id ) {
	if ( 'menu_order' === $column ) {
		$post = get_post( $post_id );
		printf(
			'<span class="soames-order" data-parent="%d"><span class="soames-position">%d</span></span>',
			$post->post_parent,
			$post->menu_order
		);
	}
}, 10, 2 );

add_filter( 'manage_edit-docs_sortable_columns', function ( $columns ) {
	$columns['menu_order'] = 'menu_order';
	return $columns;
} );

// ── Default the list to menu_order so the drag order is what authors see ───────

add_action( 'pre_get_posts', function ( $query ) {
	if ( ! is_admin() || ! $query->is_main_query() ) {
		return;
	}
	$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
	if ( ! $screen || 'edit-docs' !== $screen->id ) {
		return;
	}
	if ( ! $query->get( 'orderby' ) ) {
		$query->set( 'orderby', [ 'menu_order' => 'ASC', 'title' => 'ASC' ] );
	}
} );
