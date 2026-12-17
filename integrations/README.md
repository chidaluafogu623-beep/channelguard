# VANTORA integrations

This branch establishes a read-only discovery foundation for external integrations.

## Endpoints

- Public offers API: `GET /api/integrations/v1/offers?q=design&limit=12`
- MCP endpoint for ChatGPT app development: `POST /api/mcp`
- MCP tools: `find_vantora_offers`, `join_vantora`
- WordPress plugin: `integrations/wordpress/vantora-marketplace/vantora-marketplace.php`

The API and MCP server expose only published listings. They do not expose seller private data, customer records, campaign controls, billing, or credentials. The initial MCP tools are read-only; registration is provided as a link to the existing VANTORA signup flow.

## WordPress

Install the plugin directory as a ZIP in WordPress. Use the shortcode on a page or post:

```
[vantora_offers search="graphic design" limit="6"]
[vantora_offers category="Digital services" limit="8"]
```

The plugin fetches from VANTORA server-side and caches results for five minutes. It does not need a VANTORA API key.

## ChatGPT

Configure a custom MCP app against:

```
https://channelguard-next.vercel.app/api/mcp
```

The endpoint is an initial public read-only MCP implementation. Test with the Apps SDK before any public directory submission. Public submission still requires developer account verification, privacy and support information, policy review, and a successful app review.

## Shopify

Shopify public distribution is a separate app project requiring Shopify developer credentials, merchant-approved OAuth scopes, app review, and a privacy/data-handling implementation. Do not request product write scopes until the product sync behavior and merchant consent UX are complete.

## Release status

This is an integration foundation, not a claim that the ChatGPT app or WordPress plugin has been publicly approved or listed. Validate the deployed API against live VANTORA data and run CI before release.
