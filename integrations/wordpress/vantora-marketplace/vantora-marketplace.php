<?php
/**
 * Plugin Name: VANTORA Marketplace
 * Description: Display published VANTORA products and services on your WordPress site.
 * Version: 1.0.0
 * Author: VANTORA
 * License: GPLv2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: vantora-marketplace
 * Requires at least: 5.8
 * Requires PHP: 7.0
 */

if (!defined('ABSPATH')) { exit; }

define('VANTORA_MARKETPLACE_API', 'https://channelguard-next.vercel.app/api/integrations/v1/offers');

function vantora_marketplace_shortcode($atts) {
    $atts = shortcode_atts(array('search' => '', 'category' => '', 'limit' => 6), $atts, 'vantora_offers');
    $limit = max(1, min(12, absint($atts['limit'])));
    $search = sanitize_text_field($atts['search']);
    $category = sanitize_text_field($atts['category']);
    if (strlen($search) < 2 && $category === '') {
        return '<p>' . esc_html__('Add a search term or category to display VANTORA offers.', 'vantora-marketplace') . '</p>';
    }

    $cache_key = 'vantora_offers_' . md5($search . '|' . $category . '|' . $limit);
    $payload = get_transient($cache_key);
    if (false === $payload) {
        $url = add_query_arg(array_filter(array(
            'q' => $search,
            'category' => $category,
            'limit' => $limit,
        )), VANTORA_MARKETPLACE_API);
        $response = wp_remote_get($url, array('timeout' => 8, 'headers' => array('Accept' => 'application/json')));
        if (is_wp_error($response) || 200 !== wp_remote_retrieve_response_code($response)) {
            return '<p>' . esc_html__('VANTORA offers are temporarily unavailable.', 'vantora-marketplace') . '</p>';
        }
        $payload = json_decode(wp_remote_retrieve_body($response), true);
        if (!is_array($payload) || !isset($payload['items']) || !is_array($payload['items'])) {
            return '<p>' . esc_html__('VANTORA returned an unexpected response.', 'vantora-marketplace') . '</p>';
        }
        set_transient($cache_key, $payload, 5 * MINUTE_IN_SECONDS);
    }

    if (empty($payload['items'])) {
        return '<p>' . esc_html__('No matching published VANTORA offers were found.', 'vantora-marketplace') . ' <a href="https://channelguard-next.vercel.app/auth?role=seller" rel="nofollow">' . esc_html__('List your business', 'vantora-marketplace') . '</a></p>';
    }

    $html = '<div class="vantora-marketplace-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px">';
    foreach ($payload['items'] as $item) {
        $html .= '<article style="border:1px solid #e5e7eb;border-radius:12px;padding:16px">';
        if (!empty($item['image_url'])) {
            $html .= '<img loading="lazy" style="width:100%;height:160px;object-fit:cover;border-radius:8px" src="' . esc_url($item['image_url']) . '" alt="' . esc_attr($item['title'] ?? '') . '">';
        }
        $html .= '<small>' . esc_html($item['category'] ?? '') . '</small>';
        $html .= '<h3>' . esc_html($item['title'] ?? '') . '</h3>';
        $html .= '<p>' . esc_html(wp_trim_words($item['description'] ?? '', 24)) . '</p>';
        if (isset($item['price']) && null !== $item['price']) {
            $html .= '<strong>' . esc_html(($item['currency'] ?? '') . ' ' . number_format_i18n((float) $item['price'])) . '</strong>';
        }
        if (!empty($item['url'])) {
            $html .= '<p><a href="' . esc_url($item['url']) . '" rel="noopener">' . esc_html__('View on VANTORA', 'vantora-marketplace') . ' &rarr;</a></p>';
        }
        $html .= '</article>';
    }
    $html .= '</div><p><a href="https://channelguard-next.vercel.app/discover">' . esc_html__('Explore all VANTORA offers', 'vantora-marketplace') . ' &rarr;</a></p>';
    return $html;
}
add_shortcode('vantora_offers', 'vantora_marketplace_shortcode');
