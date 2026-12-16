# CarClubChat

A small private community chat for car club members. Members can create accounts with an email, username, and password, then send messages in club channels.

## Run locally

Requires Node.js 20 or newer.

```bash
npm start
```

Open http://localhost:3000.

## Features

- Email, username, and password account creation
- Sign-in with email or username
- Secure password hashing with PBKDF2
- HTTP-only session cookies
- General, car-talk, and events channels
- Persistent JSON data storage in `data/store.json`