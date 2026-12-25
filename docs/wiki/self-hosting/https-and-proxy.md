---
title: HTTPS and a proxy
description: Put a DBTableSketch server behind Caddy or nginx with HTTPS, and tell it its address and its proxy.
---

The server itself speaks plain HTTP. When people reach it over a network, put
a reverse proxy with HTTPS in front of it. Otherwise passwords and diagrams
travel unprotected, and browsers turn off some features, such as the **Copy**
buttons.

Give DBTableSketch a host name of its own, such as `diagrams.example.com`. It
cannot run below a path of another site.

## Two settings

```yaml
environment:
  DBTABLESKETCH_PUBLIC_URL: https://diagrams.example.com
  DBTABLESKETCH_TRUST_PROXY: "true"
```

### The public address

`DBTABLESKETCH_PUBLIC_URL` is the address in the browser, with `https://`.
It does two things:

- The sign-in cookie is sent over HTTPS only.
- Changes are accepted only from pages at that address. If it does not match
  what people open, signing in fails with "This request came from another
  site."

### Trust the proxy

The server counts wrong passwords by network address, to slow down guessing.
Behind a proxy, every request seems to come from the proxy. Without this
setting, a few people who mistype their password can lock out everyone for up
to 15 minutes.

With `DBTABLESKETCH_TRUST_PROXY` set to `true`, the server takes the address
from the `X-Forwarded-For` header, which the proxy sets. It uses the last
address in it.

**Leave it off when there is no proxy.** Anyone can send that header. A person
who reaches the server directly could give a new address with every guess, and
the limit would never stop them. For the same reason, let only the proxy reach
the port. If it runs on the same machine, publish the port like this:

```yaml
ports:
  - "127.0.0.1:8080:8080"
```

With a second proxy in front, such as a CDN, the last address is that of the
CDN. Configure your own proxy to find the visitor's address and to pass on only
that.

## Caddy

Caddy gets the certificate by itself and sets the headers. This is the whole
`Caddyfile`:

```text
diagrams.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

## nginx

```nginx
server {
    listen 443 ssl;
    server_name diagrams.example.com;

    ssl_certificate     /etc/ssl/diagrams.example.com/fullchain.pem;
    ssl_certificate_key /etc/ssl/diagrams.example.com/privkey.pem;

    client_max_body_size 64m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
    }
}
```

`client_max_body_size` matters: nginx refuses anything over 1 MB otherwise, so
a large diagram would not be saved.

## If the proxy runs in Docker too

Put it in the same `compose.yaml`. It then reaches the server by the name of
its service, `dbtablesketch:8080` in place of `127.0.0.1:8080`, and the server
needs no `ports` at all.

## Pages in other sites

Only [embeds](../sharing/embeds.md), whose address starts with `/embed/`, may
be shown inside other sites. The server sends the headers for that. If your
proxy adds `X-Frame-Options` or `Content-Security-Policy` headers of its own,
leave them out for `/embed/`.
