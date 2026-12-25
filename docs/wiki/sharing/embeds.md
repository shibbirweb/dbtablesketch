---
title: Embeds
description: Show a diagram or its documentation inside another web page, always as you last saved it.
---

A [public](./public-link.md) diagram on a self-hosted server can be shown
inside another page, such as a wiki or your project's documentation.

## Add one

1. Make the diagram [public](./public-link.md#make-a-diagram-public).
2. Choose **Share > Embed**.
3. Under **What to show**, choose **Canvas** for the diagram or **Docs** for its
   [documentation](../editor/docs-view.md). A preview shows how it looks.
4. Click **Copy**, and paste the HTML into your page:

```html
<iframe src="https://diagrams.example.com/embed/SHARE-ID" title="Online shop" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>
```

Change `width` and `height` to fit. The two `fullscreen` parts let visitors
open the diagram on the whole screen.

## What visitors can do

They can drag to move around and zoom. The bar has **Fit to view**, zoom
buttons, **Full screen** and **Open in DBTableSketch**, which opens the
[public page](./public-link.md#what-visitors-see) in a new tab. Nothing can be
changed, and nobody needs to sign in.

The embed follows every save, within about 30 seconds.

## If it does not show

- **This diagram is not shared.** The diagram is private again or has a new
  link. Copy the HTML again.
- **The space stays empty.** If your page uses HTTPS, your server must too. See
  [HTTPS and a proxy](../self-hosting/https-and-proxy.md). A proxy that adds its
  own [frame headers](../self-hosting/https-and-proxy.md#pages-in-other-sites)
  also blocks embeds.
- **The HTML shows as text, or disappears.** The site does not allow embeds in
  its pages; GitHub does not in a README. Use the
  [picture with a link](./public-link.md#put-it-in-a-readme-or-a-pull-request).
