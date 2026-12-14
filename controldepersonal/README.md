# Control de Personal — Stack Angular + Node.js + TypeScript + Prisma + PostgreSQL

Versión migrada en carpeta independiente (`controldepersonal-angular`) sin modificar el proyecto PHP/MySQL original.

## Requisitos
- Node.js 20+
- PostgreSQL 15+

## 1. Base de datos PostgreSQL + Backend
```powershell
cd backend
# Ajusta DATABASE_URL en backend/.env con tu usuario/clave de PostgreSQL
npx.cmd prisma db push
npm.cmd run prisma:seed
npm.cmd run dev
```
La API corre en `http://localhost:3001`.

## 2. Frontend Angular
```powershell
cd frontend
npm.cmd start
```
Abre `http://localhost:4200`.

## Credenciales iniciales (del seed)
- **Administrador La Paz:** `adminLaPaz` / `adminLaPaz`
- **Gestor Nacional (Supervisor solo lectura + creación de usuarios regionales):** `gestor` / `*kdu140876$`
- **Administradores regionales (`santa_cruz`, `cochabamba`, `policonsultorio`, `policonsultorio_elalto`, `obrajes`, etc.):** contraseña `kdu140876`
