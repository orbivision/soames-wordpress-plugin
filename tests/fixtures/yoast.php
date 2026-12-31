<?php
// Process-local schema fixture matching the addon's lazy fields. No plugin install
// or saved keyphrase is needed in the shared CI WordPress.
defined( 'WP_CLI' ) || exit;
add_action( 'graphql_register_types', static function () {
    foreach ( [ 'Post' => 'PostTypeSEO', 'Category' => 'TaxonomySEO' ] as $parent => $type ) {
        register_graphql_object_type( $type, [
            'fields' => [ 'focuskw' => [ 'type' => 'String' ], 'title' => [ 'type' => 'String' ] ],
        ] );
        register_graphql_field( $parent, 'seo', [
            'type' => $type,
            'resolve' => static function () {
                return [ 'title' => 'public', 'focuskw' => static function () { return 'editor'; } ];
            },
        ] );
    }
}, 99 );

$post_id = (int) $args[0];
$term_id = (int) get_option( 'default_category' );
$query = "{ post(id:$post_id,idType:DATABASE_ID){s:seo{title phrase:focuskw}} category(id:$term_id,idType:DATABASE_ID){s:seo{title phrase:focuskw}} }";
foreach ( [ 0, (int) $args[1], (int) get_user_by( 'login', 'admin' )->ID ] as $id ) {
    wp_set_current_user( $id );
    $result = graphql( [ 'query' => $query ] );
    foreach ( [ 'post', 'category' ] as $kind ) {
        $expected = [ 'title' => 'public', 'phrase' => $id === (int) get_user_by( 'login', 'admin' )->ID ? 'editor' : null ];
        if ( ! empty( $result['errors'] ) || ( $result['data'][ $kind ]['s'] ?? null ) !== $expected ) {
            WP_CLI::error( "Unexpected SEO visibility for $kind, user $id: " . wp_json_encode( $result ) );
        }
    }
}
WP_CLI::success( 'Yoast permissions verified' );
