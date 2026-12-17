# Alta de equipos con QR de SosaDiaz

En Operaciones → Inventario → Agregar equipo, el administrador puede usar la cámara, cargar una foto del QR o introducir el ID/URL con un lector físico. El alta manual sigue disponible.

Los QR existentes (`https://inventario…/?equipo=VR-001`) no cambian. Rentatech extrae el ID y consulta únicamente `id` y `name` del documento `inventoryItems/{id}` mediante Firestore REST. La URL del QR nunca se visita. El endpoint de consulta requiere una sesión de administrador.

El administrador selecciona el producto/modelo comercial de Rentatech. No se crean productos ni se deduce su modelo por el nombre del inventario. Guardar vuelve a consultar el documento en el servidor para conservar los datos originales, aunque el cliente intente cambiarlos.

## Datos y duplicados

- Se conserva el UUID interno de Rentatech.
- `asset_tag` guarda el ID original; los códigos recibidos se recortan y convierten a mayúsculas.
- `asset_name` conserva el nombre de la unidad física y aparece en la tabla de inventario.
- `source_inventory_id` identifica las unidades importadas. El ID y nombre originales quedan protegidos durante su edición.
- Un índice único sobre `upper(btrim(asset_tag))` protege altas y ediciones manuales y por QR, incluso concurrentes y entre productos distintos.
- El serial mantiene su restricción única existente.

## Configuración y despliegue

1. Configurar `INVENTORY_FIREBASE_PROJECT_ID` en el servidor con el mismo proyecto que `NEXT_PUBLIC_FIREBASE_PROJECT_ID` de inventario-sosa. No necesita claves administrativas ni escribe en Firebase.
2. Aplicar `supabase/migrations/20261214000100_inventory_qr.sql` con el mecanismo de migraciones existente (`npm run db:migrate`; también se ejecuta al compilar). Si `MIGRATION_DATABASE_URL` está definida, ese mecanismo la usa.
3. Desplegar la aplicación compilada. La cámara requiere HTTPS o localhost y permiso del usuario. Siempre se puede cargar una imagen o introducir el ID.

La consulta utiliza los permisos de lectura existentes en Firestore. Si estos cambian o la conexión falla, se muestra un error y se mantiene la alternativa manual; no se crea una unidad ficticia.

Antes de crear el índice, la migración detecta colisiones históricas por espacios o mayúsculas. Ante una colisión aborta sin fusionar, renombrar ni eliminar equipos. Para localizarlas:

```sql
SELECT upper(btrim(asset_tag)) AS normalized_code, array_agg(asset_tag) AS codes
FROM public.inventory_unit
GROUP BY upper(btrim(asset_tag))
HAVING count(*) > 1;
```

Operaciones actualiza sus datos al abrir Fotos de productos para incluir los productos creados desde otra pestaña. Los productos sin foto ya están incluidos por la consulta existente.

## Verificación

- `npm test`: análisis del QR, consulta de Firebase, errores y autorización del endpoint.
- `npm exec -- vitest run tests/integration/inventory-qr.test.ts --no-file-parallelism`: base local aislada, altas simultáneas, normalización, identidad original y restricciones de base de datos.
- `npm exec -- playwright test tests/e2e/inventory-qr.spec.ts`: lectura real de una imagen QR, lectura de un flujo de vídeo simulado con apagado de cámara, alta manual, duplicados y alta/foto de un producto nuevo. Las respuestas de inventario se simulan en las pruebas visuales; la cámara física requiere comprobación en el dispositivo final. Requiere la base local de desarrollo y una compilación actualizada.

La fixture `tests/fixtures/inventory-qr-label.png` codifica `https://inventario.example/?equipo=VR-QR-QA-001`.
