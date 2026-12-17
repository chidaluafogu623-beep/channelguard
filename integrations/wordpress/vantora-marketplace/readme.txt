=== VANTORA Marketplace ===
Contributors: vantora
Tags: marketplace, products, services, listings, ecommerce
Requires at least: 5.8
Requires PHP: 7.0
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Display published products and services from the VANTORA marketplace on any WordPress website using a simple shortcode.

== Description ==

VANTORA Marketplace connects your WordPress website to public listings from VANTORA. Add a shortcode to a page or post to display matching offers, including their title, category, short description, price when available, image when available, and a link to view the offer on VANTORA.

The plugin retrieves published offer information from the VANTORA service. It does not process payments or store customer payment details on your WordPress website.

== Installation ==

1. Upload the `vantora-marketplace` folder to the `/wp-content/plugins/` directory, or install the ZIP through the WordPress Plugins screen.
2. Activate **VANTORA Marketplace** in the Plugins screen.
3. Add the shortcode to a page or post. Include a search term or category.

== Usage ==

Search for offers:

[ `vantora_offers search="design" limit="6"` ]

Display offers from a category:

[ `vantora_offers category="Design" limit="6"` ]

The `limit` attribute accepts a value from 1 to 12. A search term must contain at least two characters when no category is supplied.

== Privacy ==

When the shortcode is displayed, the plugin sends the configured search term, category, and result limit to the VANTORA API to retrieve matching public listings. The response is cached on the WordPress site for five minutes. The plugin does not send WordPress user account details or visitor form data to VANTORA.

Visitors who follow an offer link leave the WordPress website and visit VANTORA. Their use of VANTORA is subject to VANTORA's own privacy information and terms.

== Frequently Asked Questions ==

= Does this plugin process orders or payments? =

No. It displays public VANTORA listings and links visitors to the offer page on VANTORA.

= Do I need a VANTORA account? =

A visitor can view displayed listings without a WordPress account. Sellers need to use VANTORA's seller registration process to publish offers.

= Why are no offers displayed? =

Check that the search term or category matches published VANTORA offers and that your website can connect to the VANTORA service.

== Changelog ==

= 1.0.0 =
* Initial release.
* Display published VANTORA offers using the [vantora_offers] shortcode.
* Support search, category filtering, result limits, and five-minute response caching.
