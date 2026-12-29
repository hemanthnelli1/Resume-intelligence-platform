FROM node:24-bookworm-slim AS build
WORKDIR /workspace
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000 APP_ENV=production
WORKDIR /srv
COPY requirements.txt .
RUN pip install --disable-pip-version-check --no-cache-dir -r requirements.txt && useradd --system --create-home nexhem
COPY --from=build /workspace/dist ./dist
COPY app.py migrate.py skills.json ./
COPY nexhem ./nexhem
RUN mkdir /srv/data && chown nexhem /srv/data
ENV DATABASE_URL=sqlite:////srv/data/nexhem.db
USER nexhem
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:'+os.getenv('PORT','8000')+'/ready',timeout=4)"
CMD ["sh","-c","python migrate.py && exec gunicorn --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 120 app:app"]
