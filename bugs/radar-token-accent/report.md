# Upload keeps failing with 401 even though my token was accepted

I set up a new project and picked my own API token instead of a generated one. It is a long
passphrase, well over 32 characters, with no spaces. A couple of the words are French, so it has
an é and a ç in it.

Registering the project worked, with no warning. But every upload from CI is then refused with
401 Unauthorized. I copied the token again to be sure and got the same thing. When I switched to
a token with only plain letters and digits, uploads worked straight away.

If a token like mine can't work, I'd expect to be told when I register it, not to find out from
failing uploads.
