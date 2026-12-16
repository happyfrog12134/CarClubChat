# Frog AI

A friendly chatbot prototype with sample responses and a polished conversation interface.

## Publish with GitHub Pages

The GitHub Actions workflow publishes the contents of `public/` whenever changes are pushed to `main`. Enable **Settings → Pages → Build and deployment → GitHub Actions** in the repository to activate publishing.

This is a front-end demo: it does not connect to ChatGPT or any AI service. Sample replies demonstrate the chat flow. Conversation history is saved only in the current browser and does not sync across devices.

For local testing, serve the `public/` directory with any static web server. For example:

```bash
python3 -m http.server 3000 --directory public
```