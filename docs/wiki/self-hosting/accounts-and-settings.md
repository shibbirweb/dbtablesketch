---
title: Accounts and settings
description: Let people sign up, manage your own account, reset a forgotten password, and set up the playground and the update check.
---

The first account, made during the setup, is the server's admin. All other
accounts are members. Each person sees only their own diagrams, and so does the
admin.

## Let people in

People create their own accounts:

1. On the list of your diagrams, choose **Settings**, then **Instance**.
2. Turn on **Public sign-up** and click **Save**.
3. Send people the address of the server. The sign-in page now has **Create an
   account**.
4. When everyone has an account, turn it off again.

While it is on, anyone who can reach the server can make an account, and an
email address is not checked. Leave it off on a server that is open to the
internet, except for the time you need it.

There is no page yet where the admin adds, changes or removes the accounts of
others.

## Signing in

You stay signed in for 30 days after your last visit. After 5 wrong passwords
for one email, or 20 in all from one network address, the server refuses more
tries for up to 15 minutes. The page says how long to wait.

## Your account

**Settings > Account** has:

- **Profile**: your name and email. A new email needs your current password.
- **Password**: a new one signs you out everywhere except in this browser.
- **Session**: **Sign out** ends it in this browser, and **Sign out
  everywhere** on every device.
- **Delete account**: deletes your account and all your diagrams, for good. It
  asks for your password and your email. The admin's account cannot be deleted.

## A forgotten password

The server sends no emails. Whoever runs it sets a new password from the
command line:

```sh
docker exec -it dbtablesketch dbtablesketch reset-password --email ana@example.com
```

It asks for the new password twice, and signs that person out everywhere. They
can then change it under **Settings > Account**.

With Compose, use `docker compose exec` in place of `docker exec -it`. Without
Docker, run `./dbtablesketch reset-password --email ana@example.com` in the
folder you start the server from, with the same settings. In a script, add
`--password-stdin` and send the password as one line.

## The dashboard

After signing in you see your diagrams as cards. Sort them by **Last edited**,
**Created** or **Name**. Click the star on a card to find it under
**Favorites**. The `...` menu, or a right-click, has **Open in a new tab**,
**Edit** for the name and description, **Make a copy** and **Delete**.

**New diagram** starts with an empty diagram, an import or a diagram file.
[Saving on a server](../editor/saving.md#saving-on-a-server) explains the rest.

## Instance settings

**Settings > Instance** is there for the admin only. Click **Save** after a
change; no restart is needed.

| Setting | At first | What it does |
| --- | --- | --- |
| **Public sign-up** | Off | Lets people create accounts |
| **Playground without an account** | On | Opens the [playground](#the-playground) |
| **Tables per playground diagram** | No limit | The most tables a playground diagram may have, from 1 to 10000 |
| **Snapshot links expire** | Off | Deletes [snapshots](../sharing/snapshot-links.md#how-long-a-link-works) that nobody opens |
| **Update check** | Off | Looks for [new versions](#updates) |

### The playground

At `/draw`, people can use the editor without an account. The sign-in page
links to it as **Try without an account**. Their diagrams stay in their own
browser, as on this site, and are not sent to your server. The exception is a
[snapshot link](../sharing/snapshot-links.md), which stores a copy on it.

**Save to account** moves such a diagram to the server, after signing in. The
table limit does not count there.

If you turn the playground off, `/draw` leads to the sign-in page. Diagrams
that people have in their browsers are not deleted, and are there again when
you turn it back on. Snapshot links made before still open.

### Updates

**Update check** decides when the server asks GitHub for new releases:

- **Off**: never.
- **Manual**: when you click **Check for updates**, at most once a day.
- **Daily**: once a day.

**Updates**, below the settings, shows the version you run and a newer one with
its release notes and how to get it. The server does not
[upgrade](./backup-and-upgrade.md#upgrade) itself. A beta is offered newer betas
and stable releases.

The request holds the version you run, and nothing about your diagrams or
accounts. It is the only one the server makes to the internet by itself.
