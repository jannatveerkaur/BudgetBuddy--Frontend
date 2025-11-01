Simple static frontend for BudgetBuddy

Open `frontend/static/index.html` directly in a browser (double-click) or serve it with a simple HTTP server:

# From the project root

```bash
cd frontend/static
# Option 1: Python's simple HTTP server
python3 -m http.server 8000
# Then open http://localhost:8000 in your browser

# Option 2: use Node's http-server if you have it
npx http-server -c-1 .  # disables caching
```

This static site is intentionally minimal and requires no bundler (no Vite/Parcel). It demonstrates the Home page, a simple transaction prompt, and live build-time shown on load.