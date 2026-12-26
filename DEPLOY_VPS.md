# Despliegue en VPS (Ubuntu 24.04 + Docker + Apache2)

Esta guía despliega **Boletos + Sorteos** en `https://sorteo-boletos.duckdns.org` usando el puerto libre **`127.0.0.1:4100`** sin modificar ningún otro proyecto de tu VPS.

## 1. Clonar el repositorio en el VPS

```bash
mkdir -p ~/apps
cd ~/apps
git clone https://github.com/ArturoFY/Sorteos-Boletos.git
cd Sorteos-Boletos
```

## 2. Configurar variables de entorno

```bash
cp .env.example .env
nano .env
```

Define tu correo y contraseña segura en `ADMIN_EMAIL` y `ADMIN_PASSWORD`, manteniendo `HOST_PORT=4100` y `COOKIE_SECURE=true`.

## 3. Levantar el contenedor con Docker Compose

```bash
mkdir -p data
sudo chown -R 1000:1000 data
docker compose up -d --build
```

Verifica que quedó saludable en `127.0.0.1:4100`:

```bash
docker compose ps
curl -s http://127.0.0.1:4100/api/health
```

## 4. Configurar Apache2 para `sorteo-boletos.duckdns.org`

Habilita los módulos de proxy/WebSocket (si no estaban activos):

```bash
sudo a2enmod proxy proxy_http proxy_wstunnel rewrite headers
```

Copia el VirtualHost dedicado y actívalo:

```bash
sudo cp deploy/apache-sorteo-boletos.conf /etc/apache2/sites-available/sorteo-boletos.conf
sudo a2ensite sorteo-boletos.conf
sudo apache2ctl configtest
sudo systemctl reload apache2
```

## 5. Activar HTTPS con Certbot

```bash
sudo certbot --apache -d sorteo-boletos.duckdns.org
```

Certbot generará automáticamente el VirtualHost `:443` con SSL y redirección desde HTTP.
Para que Express reconozca HTTPS detrás de Apache2, asegúrate de que en `/etc/apache2/sites-available/sorteo-boletos-le-ssl.conf` aparezca:

```apache
RequestHeader set X-Forwarded-Proto "https"
```

Luego recarga Apache2:

```bash
sudo apache2ctl configtest && sudo systemctl reload apache2
```

## 6. Actualizaciones y respaldo de SQLite

- **Actualizar la app** tras hacer `git push`:
  ```bash
  cd ~/apps/Sorteos-Boletos
  git pull
  docker compose up -d --build
  ```
- **Respaldo de base de datos**: todos los sorteos, boletos, participantes y ganadores viven en `./data/sorteos.db`.
