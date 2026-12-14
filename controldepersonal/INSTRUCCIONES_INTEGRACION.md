# Integración de Recursos Humanos — Control de Personal en `integranet`

Rama: **`feat/control-personal-rrhh`** (no modifica `main` ni ningún otro módulo existente de `integranet`, incluyendo `/rrhh`).

## Qué incluye esta rama
- **`frontend/src/app/features/control-personal/`**: módulo wrapper de `integranet` que embebe Control de Personal con el mismo tema claro/oscuro (piedra cálida + naranja institucional `#ED7900`), submenús en el panel izquierdo, chip de usuario activo, selector de regional (para `gestor`), botón de cambio de contraseña y botón **Cambiar usuario**.
- **`frontend/src/app/app-routing.module.ts`**: agrega únicamente la ruta `/control-personal`.
- **`controldepersonal/`**: aplicación completa de Control de Personal (backend Node/Express/Prisma + frontend Angular) ya adaptada para modo embebido (`?embed=1`) y con modo independiente intacto.
- **`controldepersonal/backup_controldepersonal.sql`**: respaldo actualizado de `controldepersonal_pg` (incluye las 14 regionales activas: `Regional La Paz`, `Regional Santa Cruz`, `Regional Cochabamba`, `Regional Oruro`, `Regional Potosí`, `Regional Tupiza`, `Regional Sucre`, `Regional Tarija`, `Regional Trinidad`, `Regional Riberalta`, `Regional Cobija`, `Sub Regional Yacuiba`, `Oficina Nacional` y `Hospital La Paz`).
- **`controldepersonal/integranet_menu_control_personal.sql`**: script SQL idempotente que registra el módulo `42` (*Recursos Humanos - Control de Personal*) en **ADMINISTRACIÓN** y sus 9 submenús en el panel izquierdo de `integranet`.

---

## Cómo bajarlo y levantarlo

### 1. Clonar o cambiar a la rama
```bash
git clone -b feat/control-personal-rrhh https://github.com/RicardoMattos780/integranet.git
cd integranet
```
Si ya tienes el repositorio clonado:
```bash
git fetch origin
git checkout feat/control-personal-rrhh
git pull origin feat/control-personal-rrhh
```

### 2. Bases de datos en PostgreSQL 17
1. **Base de `controldepersonal_pg`** (crear y restaurar respaldo):
   ```bash
   psql -h 127.0.0.1 -p 5432 -U postgres -c "CREATE DATABASE controldepersonal_pg;"
   psql -h 127.0.0.1 -p 5432 -U postgres -d controldepersonal_pg -f controldepersonal/backup_controldepersonal.sql
   ```
2. **Base de `integranet`** (registrar módulo y 9 submenús):
   ```bash
   psql -h 127.0.0.1 -p 5432 -U postgres -d <NOMBRE_BD_INTEGRANET> -f controldepersonal/integranet_menu_control_personal.sql
   ```

### 3. Variables de entorno de Control de Personal
Copia `controldepersonal/backend/.env.example` a `controldepersonal/backend/.env` (o créalo) con:
```env
PORT=3001
DATABASE_URL="postgresql://postgres:TU_CLAVE@127.0.0.1:5432/controldepersonal_pg?schema=public"
JWT_SECRET="control_personal_csc_2026_super_secret"
JWT_EXPIRES_IN="12h"
CORS_ORIGIN="http://localhost:4200,http://localhost:4212"
```

### 4. Levantar Control de Personal (2 terminales)
```bash
# Terminal 1 — Backend (puerto 3001)
cd controldepersonal/backend
npm install
npm run prisma:generate
npm run dev

# Terminal 2 — Frontend (puerto 4200)
cd controldepersonal/frontend
npm install
npm start
```

### 5. Levantar `integranet` (2 terminales)
```bash
# Terminal 3 — Backend de integranet
cd backend
npm install
npx prisma migrate deploy
npm run dev

# Terminal 4 — Frontend de integranet
cd frontend
npm install
npm start
```

### 6. Acceder
1. Abre `integranet` en el navegador y entra a **ADMINISTRACIÓN → Recursos Humanos - Control de Personal**.
2. Para probar **Control de Personal**, usa los usuarios de prueba (`adminLaPaz` / `adminLaPaz`, `gestor` / `gestor123`, `luis.cuno` / `1234321`, `abad.guitirrez` / `123456`).
3. Para cambiar de usuario o regional sin salir de `integranet`, usa la barra superior del módulo (**`Cambiar usuario`** y selector de regional para `gestor`).
