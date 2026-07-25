# NestGate – DigitalOcean Production Deployment Guide

This guide provides step-by-step instructions for deploying the **NestGate Backend (Node.js/Express API, PostgreSQL database, and Redis cache)** onto a **DigitalOcean Droplet** using Docker Compose and Nginx.

---

## Table of Contents
1. [Prerequisites](#1-prerequisites)
2. [Step 1: Connect to your Droplet](#step-1-connect-to-your-droplet)
3. [Step 2: Install Docker & Docker Compose](#step-2-install-docker--docker-compose)
4. [Step 3: Clone Repository](#step-3-clone-repository)
5. [Step 4: Configure Production Environment Variables](#step-4-configure-production-environment-variables)
6. [Step 5: Launch Containers](#step-5-launch-containers)
7. [Step 6: Run Database Migrations & Seeds](#step-6-run-database-migrations--seeds)
8. [Step 7: Configure Nginx Reverse Proxy & SSL (HTTPS)](#step-7-configure-nginx-reverse-proxy--ssl-https)
9. [Step 8: Update Mobile Apps API Endpoint](#step-8-update-mobile-apps-api-endpoint)
10. [Useful Maintenance Commands](#useful-maintenance-commands)

---

## 1. Prerequisites
- A DigitalOcean Droplet running **Ubuntu 22.04 LTS** or **24.04 LTS**.
- SSH access to the droplet (`root` account or a sudo user).
- (Optional) A custom domain pointing to your Droplet IP address (for HTTPS/SSL).

---

## Step 1: Connect to your Droplet
Open your terminal and SSH into your Droplet (replace `YOUR_DROPLET_IP` with your actual Droplet IP address):

```bash
ssh root@YOUR_DROPLET_IP
```

---

## Step 2: Install Docker & Docker Compose
Run the following commands inside the Droplet terminal:

```bash
# 1. Update system package index
apt update && apt upgrade -y

# 2. Install Docker using the official installation script
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh

# 3. Verify installation
docker --version
docker compose version
```

---

## Step 3: Clone Repository
Clone your project repository onto the server:

```bash
# Create directory and clone codebase
git clone https://github.com/YOUR_GITHUB_USERNAME/nestgate.git /var/www/nestgate
cd /var/www/nestgate
```

---

## Step 4: Configure Production Environment Variables
Create the production environment file for the API service:

```bash
nano packages/api/.env
```

Paste and adjust the following configurations:

```env
# ── Application Configuration ──
NODE_ENV=production
PORT=3000
APP_NAME=NestGate
API_VERSION=v1

# ── Internal Docker Network Database & Redis URLs ──
DATABASE_URL="postgresql://nestgate_user:nestgate_pass@postgres:5432/nestgate_db?schema=public"
REDIS_URL="redis://redis:6379"

# ── Security & Authentication Keys ──
JWT_SECRET=production_super_secret_key_change_me_to_random_string_12345
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=30d

# ── OTP Settings ──
OTP_LENGTH=6
OTP_TTL_SECONDS=300
OTP_MAX_ATTEMPTS=3

# ── Rate Limiting & CORS ──
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
CORS_ORIGINS=*

# ── Logging ──
LOG_LEVEL=info
```
*Save and exit nano: Press `Ctrl + O`, hit `Enter`, then press `Ctrl + X`.*

---

## Step 5: Launch Containers
Use Docker Compose to build and start PostgreSQL, Redis, and the API container in detached mode:

```bash
docker compose --profile full up -d --build
```

Verify that all services are running and healthy:

```bash
docker compose ps
```

---

## Step 6: Run Database Migrations & Seeds
Run Prisma migrations and database seeds directly inside the running API container:

```bash
# Run Prisma database migrations
docker compose exec api yarn api:migrate

# Seed initial system data (Users, Gates, Society details)
docker compose exec api yarn api:seed
```

Test the internal health endpoint:
```bash
curl http://localhost:3000/health
```

---

## Step 7: Configure Nginx Reverse Proxy & SSL (HTTPS)

### 1. Install Nginx and Certbot:
```bash
apt install -y nginx certbot python3-certbot-nginx
```

### 2. Create Nginx Site Configuration:
```bash
nano /etc/nginx/sites-available/nestgate
```

Paste the following block (replace `YOUR_DROPLET_IP` or `api.yourdomain.com`):

```nginx
server {
    listen 80;
    server_name YOUR_DROPLET_IP; # Or api.yourdomain.com

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### 3. Enable Configuration and Reload Nginx:
```bash
ln -s /etc/nginx/sites-available/nestgate /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
```

### 4. (Optional) Issue SSL Certificate (For Custom Domain):
```bash
certbot --nginx -d api.yourdomain.com
```

---

## Step 8: Update Mobile Apps API Endpoint
In your mobile client applications (`apps/resident` & `apps/mobile`), set your API base URL to point to your live server:

```typescript
// In your app's config/env.ts or API service file:
export const API_BASE_URL = 'http://YOUR_DROPLET_IP/api/v1';
// OR if using domain with SSL:
// export const API_BASE_URL = 'https://api.yourdomain.com/api/v1';
```

---

## Useful Maintenance Commands

| Action | Command |
| :--- | :--- |
| **View API Logs** | `docker compose logs -f api` |
| **View Postgres Logs** | `docker compose logs -f postgres` |
| **Restart API Service** | `docker compose restart api` |
| **Rebuild API after Code Update** | `git pull && docker compose --profile full up -d --build` |
| **Stop All Containers** | `docker compose down` |
