# Preparación de la copia actual del hospital

Origen intacto Mercury: integra. Copia autorizada creada el 20/11/2026:
integra_revision_sedes_real_h_20261120195207_5d956c.
Principal: integra_revision_sedes_real_p_20261120195520_e19112, sin cambios en este paso.

El paquete alinea las sedes del hospital con los IDs institucionales del principal
(Hospital 18, Nacional 16), conserva referencias y verifica huellas de contenido.
Aplica la decisión documental CI en 66, 103 y 106, con estado PENDIENTE y auditoría.
No fusiona 109/111 ni contratos. No carga datos todavía entre servidores, no crea
triggers de sincronización ni modifica integra. Conserva tipos y observaciones.

Guardar integra-preparar-copia-real-20261120.tar.gz en /home/kdu/integra-conciliacion/.
En Mercury:

```sh
mkdir -p -m 700 "$HOME/integra-conciliacion/carga-real-20261120"
tar -xzf "$HOME/integra-conciliacion/integra-preparar-copia-real-20261120.tar.gz" -C "$HOME/integra-conciliacion/carga-real-20261120"
cd "$HOME/Documents/INTEGRA/backend"
sudo -v
node "$HOME/integra-conciliacion/carga-real-20261120/aplicar-preparacion-copia-real.js"
```

No detener INTEGRA: sólo se bloquean filas de la copia independiente. Se requiere
psql disponible y sudo como postgres. La clave de conciliación permanece en su
ubicación privada existente; el paquete no contiene claves ni contraseñas.

Las simulaciones terminan antes de aplicar. La alineación y la corrección
documental usan transacciones separadas: si falla la segunda, la primera puede
haber quedado aplicada en la copia. No borrar ni recrear la copia; compartir la
salida para revisar el paso alcanzado. La corrección documental es idempotente.
Las secuencias pueden consumir números durante la simulación.

Resultado esperado: simulacion_verificada; catalogo_alineado con hospitalId 18,
nacionalId 16 y contenidoVerificado true; documentos_preparados aplicado true.
El estado sincronizacionActiva false es correcto: este paso prepara la carga
inicial sobre copias y no equivale a activar la sincronización real.
