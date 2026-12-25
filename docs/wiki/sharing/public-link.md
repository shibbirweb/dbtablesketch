---
title: Public links
description: Give a diagram on your server a link that anyone can open, copy it for a README, and take it back.
---

On a self-hosted server, a diagram is private: only you can open it. Make it
public, and anyone with its link can look at it, without an account. Nobody
else can change it.

On this site and in a server's playground there is no server that holds your
diagram. Use a [snapshot link](./snapshot-links.md) there.

## Make a diagram public

1. In the editor, click **Share** at the top and choose **Manage access**.
2. Choose **Public**.
3. Click **Copy** beside the link.

A globe beside the diagram's name now shows that it is public, and so does its
card in the list. Later, **Share > Copy link** copies the link again.

The link has a long random part that cannot be guessed, and the server asks
search engines not to list the page. But everyone you send it to can pass it
on.

People can open it only if they can reach your server. A link to a server at
`localhost` works on that computer alone.

## What visitors see

- The diagram as you last saved it. They can move around, zoom, and click a
  table for its details.
- **Docs**: the diagram's [documentation](../editor/docs-view.md), with a page
  for each table.
- **History**: the names and dates of its [versions](../editor/versions.md).
  Visitors can open one and compare it with the diagram of today. They do not
  see your notes or who tagged a version.

They do not see your name or email. Everything in the diagram is visible,
including comments and sticky notes.

A page that is open looks for changes every 30 seconds and shows them without
a reload. Changes you have not saved are not shown.

If you open the link yourself while signed in, it has **Open in editor**.

## Put it in a README or a pull request

**Share > Copy as Markdown** offers two texts:

- **Link**: the diagram's name as a link.
- **Image with link**: a picture of the whole diagram that leads to it when
  clicked.

```markdown
[![Online shop](https://diagrams.example.com/api/shared/SHARE-ID/image.png)](https://diagrams.example.com/s/SHARE-ID)
```

Your browser makes the picture shortly after each save, so give it a moment
before you close the tab. The site that shows the picture must be able to reach
your server. Some sites, GitHub among them, keep a copy for a while and show a
new one later.

## Take it back

Under **Share > Manage access**:

- **Private** closes the link, the embeds and the picture at once. Visitors see
  **This diagram is not shared.** If you make the diagram public again, it gets
  a new link, and the old one stays closed.
- **New link** closes the old link and makes another, if the old one reached
  the wrong people. Replace it everywhere you used it, embeds too.

A page that is already open closes at its next look for changes. Deleting the
diagram closes its link as well.
