# CarClubChat

A browser-only car club chat demo with local username-and-password accounts and channels.

## Publish with GitHub Pages

The GitHub Actions workflow publishes the contents of `public/` whenever changes are pushed to `main`. Enable **Settings → Pages → Build and deployment → GitHub Actions** in the repository to activate publishing.

Accounts use a username and password; no email address is requested. Accounts and messages are stored only in the browser's local storage. They do not sync across browsers or devices, and clearing browser data removes them. Passwords are stored as salted PBKDF2 hashes; this is a demo, not server-backed account security.

For local testing, serve the `public/` directory with any static web server. For example:

```bash
python3 -m http.server 3000 --directory public
```