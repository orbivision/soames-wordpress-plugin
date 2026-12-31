<?php
defined( 'ABSPATH' ) || exit;

// The addon returns an array of lazy fields. Check the parent while we still
// have the actual content object. A child resolver sees only that array.
add_filter( 'graphql_resolve_field', 'soames_protect_yoast_focuskw', 99, 7 );
function soames_protect_yoast_focuskw( $value, $source, $args, $context, $info, $type, $field ) {
    if ( 'seo' !== $field || ! is_array( $value ) || ! array_key_exists( 'focuskw', $value ) ) {
        return $value;
    }

    $seo_type = (string) $info->returnType;
    if ( ! in_array( $seo_type, [ 'PostTypeSEO', 'TaxonomySEO' ], true ) ) {
        return $value;
    }

    $allowed = false;
    if ( 'PostTypeSEO' === $seo_type && $source instanceof \WPGraphQL\Model\Post ) {
        $allowed = current_user_can( 'edit_post', (int) $source->ID );
    } elseif ( 'TaxonomySEO' === $seo_type && $source instanceof \WPGraphQL\Model\Term ) {
        $allowed = current_user_can( 'edit_term', (int) $source->term_id );
    }

    if ( ! $allowed ) {
        $value['focuskw'] = null;
    }
    return $value;
}
