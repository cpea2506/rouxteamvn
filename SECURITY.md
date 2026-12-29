# Security

Please report a problem privately, under **Security > Report a vulnerability** of this repository, and not
in an issue.

Useful to know:

- The public site is static. Marks and settings stay in the browser. A report that a reader sends reaches a server,
  which keeps its text, its page and its language, but no name and no address. A fingerprint of the network it came from
  is kept for a while to stop floods.
- Each opened page is counted as well, for three months. What is kept is the page, the country, the kind of device, the
  browser, the language and the website that led there. Nothing is stored in the browser to recognise somebody, no
  cookie is set and no network address is kept. A code made from the address, the browser and a random key tells readers
  apart. The key is replaced every day, so nobody can be followed from one day to the next.
- Studio, the lesson editor, is the part worth attacking. Everybody can open its sign-in page, and every request for
  data needs a session and an account that is not suspended. [`docs/studio.md`](docs/studio.md) tells how.
- `BACKUP_TOKEN` may edit D1, which exporting asks for. Whoever has it can also change the database.
- Only the newest version on `main` is looked after.
