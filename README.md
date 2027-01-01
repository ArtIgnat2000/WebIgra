# WebIgra

## GitHub Actions

- **CI** (`.github/workflows/ci.yml`) — при пуше в `main`, pull request и ручном запуске: устанавливает зависимости (если есть `package.json`), запускает тесты и сборку (если соответствующие скрипты объявлены).
- **Deploy to GitHub Pages** (`.github/workflows/deploy.yml`) — при пуше в `main` публикует статику из `dist/`, `build/` или корня репозитория (`index.html`), если она есть. Для публикации нужно включить Pages в настройках репозитория с источником «GitHub Actions».
