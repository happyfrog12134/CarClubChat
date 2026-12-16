# CarClubChat

A small private community chat for car club members. Members can create accounts with an email, username, and password, then send messages in club channels.

## Run locally

Requires Node.js 20 or newer.

```bash
npm start
```

Open http://localhost:3000.

## Publish on Render

The Render Blueprint provisions a Node web service and a persistent disk for member accounts and chat history. The disk requires Render's Starter plan. To deploy, open the [CarClubChat Render Blueprint](https://dashboard.render.com/blueprint/new?repo=https%3A%2F%2Fgithub.com%2Fhappyfrog12134%2FCarClubChat), connect your GitHub account if prompted, and choose **Apply**.

## Features

- Email, username, and password account creation
- Sign-in with email or username
- Secure password hashing with PBKDF2
- HTTP-only session cookies
- General, car-talk, and events channels
- Persistent JSON data storage in `data/store.json`