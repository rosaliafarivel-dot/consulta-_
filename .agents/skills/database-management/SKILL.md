---
name: database-management
description: Gestiona tablas, relaciones, migraciones y consultas en PostgreSQL con Prisma ORM. Úsalo para crear o modificar modelos en schema.prisma, generar migraciones (npx prisma migrate), optimizar consultas, definir índices y relaciones relacionales íntegras.
---

# Skill: Database Management (Gestor de Base de Datos y Modelado)

Esta skill define las reglas y flujos de trabajo para administrar la persistencia de datos en PostgreSQL mediante **Prisma ORM** en el backend de INTEGRA. Es compatible con **Antigravity** y **Codex**.

---

## 1. Convenciones de Modelado en `schema.prisma`

### A. Nomenclatura y Tipos
- **Modelos:** En PascalCase singular (`Empresa`, `PlanillaAporte`, `TrabajadorPlanilla`, `PortalAcceso`).
- **Mapeo a tablas:** Usar `@@map("nombre_en_snake_case")` para coincidir con la nomenclatura relacional de PostgreSQL (`empresas`, `planillas_aportes`, `trabajadores_planillas`).
- **Campos:** En camelCase con `@map("nombre_columna_snake_case")` si se requiere mapeo exacto.
- **Identificadores:** IDs auto-incrementales `@id @default(autoincrement())` o UUIDs `@id @default(uuid())`.
- **Auditoría temporal:** Incluir siempre campos de auditoría:
  ```prisma
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")
  ```

### B. Relaciones e Integridad Referencial
- Definir relaciones explícitas `@relation(fields: [...], references: [...], onDelete: Restrict / Cascade)`.
- En cotizaciones y aportes patronales, **nunca usar `onDelete: Cascade`** sobre registros financieros o depósitos ya validados; preferir `onDelete: Restrict` o marcado lógico (`estado = 'ANULADO'`).
- Crear índices explícitos `@@index([campo1, campo2])` sobre campos de búsqueda frecuente (ej. `numeroPatronal`, `periodo`, `codigoCut`, `ciNumero`).

---

## 2. Flujo de Migraciones con Prisma

### A. Desarrollo y Cambios de Esquema
1. Modificar el archivo `backend/prisma/schema.prisma`.
2. Para aplicar cambios en entorno local de desarrollo:
   ```bash
   cd backend
   npx prisma migrate dev --name descripcion_del_cambio
   ```
3. Generar el cliente actualizado de Prisma:
   ```bash
   npx prisma generate
   ```

### B. Regla Crítica: Protección contra Pérdida de Datos
- **ADVERTENCIA:** Nunca ejecutar `prisma migrate reset` en bases de datos con información real de empresas, afiliados o cotizaciones.
- Si una migración requiere modificar una columna existente con datos, escribir un paso de migración SQL controlado que preserve los registros.

---

## 3. Consultas y Transacciones ACID
- Para operaciones que involucren múltiples tablas (por ejemplo: aprobar una planilla + generar recibo oficial + actualizar estado de mora):
  ```javascript
  const resultado = await prisma.$transaction(async (tx) => {
    const planilla = await tx.planillaAporte.update({ ... });
    const recibo = await tx.reciboAporte.create({ ... });
    return { planilla, recibo };
  });
  ```
- Usar `select` o `include` selectivo para evitar traer árboles de relaciones excesivamente pesados que degraden el rendimiento.

---

## 4. Checklist de Base de Datos
- [ ] ¿El nuevo modelo tiene `createdAt` y `updatedAt`?
- [ ] ¿Las claves foráneas tienen sus índices correspondientes para evitar escaneos de tabla completa?
- [ ] ¿Se ejecutó `npx prisma generate` tras modificar el schema?
- [ ] ¿Los campos monetarios o de cotizaciones usan tipo `Decimal` o flotante de precisión fija?
