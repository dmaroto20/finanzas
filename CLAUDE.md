# Mis finanzas

PWA personal de finanzas para una sola persona, en Android, en español de Costa Rica (voseo) y colones.
Objetivo: que la plata alcance hasta fin de mes y que ningún gasto olvidado tome por sorpresa.

Publicada en https://dmaroto20.github.io/finanzas/ con cada push a `main` (GitHub Pages).

## Reglas
- **Contexto al día:** cada cambio actualiza este archivo en el mismo commit (cómo funciona, decisiones, pendientes y "Últimos cambios"). `PRODUCT.md` y `DESIGN.md` también, si les toca.
- **Sin datos personales en el repositorio:** ni montos, nombres de personas o negocios, ni correos, tampoco en pruebas o commits. En pruebas usar datos inventados (Ana, Café, Compu).
- Los datos reales viven solo en el teléfono. `respaldo/` está en `.gitignore` y existe solo en la PC; en una sesión desde el teléfono no está.
- La rama local `historial-privado` (solo en la PC) contiene datos reales: nunca subirla ni usar `git push --all`.
- Responder en español. Commits en español con formato convencional (`feat:`, `fix:`).
- Antes de una función nueva grande, acordar el plan con la persona.

## Comandos
- `npm test`: todas las pruebas. Node 24, sin dependencias que instalar.
- `npm run sw`: regenera `sw.js`. Obligatorio después de tocar `index.html`, `css/`, `js/`, `icons/` o el manifiesto; una prueba falla si se olvida.
- `python -m http.server 4173 --bind 127.0.0.1`: ver la app en local.
- Publicar: `npm run sw`, `npm test`, commit y `git push origin main`. La app instalada avisa cuando hay versión nueva.

## Estructura
HTML, CSS y módulos de JavaScript sin frameworks ni compilación.

| Archivo | Qué hace |
|---|---|
| `js/calc.js` | Todos los cálculos, puros y sin pantalla. `engine(S, hoy)` devuelve saldo, pagos, proyección, deudas, metas y meses |
| `js/app.js` | Estado, navegación, Inicio, Pagos, historial de compras, Ajustes, CSV |
| `js/deudas.js` | Préstamos, deudas con personas, fiado en un negocio y simulador de abono |
| `js/metas.js` | Metas de ahorro y su simulación |
| `js/ingresos.js` | Ingresos extra, su reparto y control mes a mes |
| `js/cierre.js` | Revisión de quincena: saldo real, pagos sin marcar, fiado y gastos olvidados |
| `js/limites.js` | Límites por quincena y sus avisos |
| `js/alcanza.js` | "¿Me alcanza?": una compra contra esta quincena y las 3 siguientes |
| `js/backup.js` | Crea y valida el respaldo antes de importar |
| `js/store.js` | IndexedDB |
| `js/ui.js`, `js/calendar.js` | Ayudas de pantalla y enlaces a Google Calendar |
| `tools/` | Generadores de `sw.js` y de íconos |
| `tests/` | Pruebas de cálculos, respaldo, PWA y arrastre |

## Datos
Colecciones en `COLS` (`js/calc.js`). Una colección o campo nuevo exige regla en `RULES` y nombre en `NAMES` (`js/backup.js`), y caso en `tests/backup.test.js`. Los respaldos viejos deben seguir entrando.

- `cfg` ajustes, `sal` salarios, `deps` depósitos adelantados
- `fixed` gastos fijos y pagos únicos. Con `cat`, `who`, `bought` es una compra que se debe
- `paid` pagos marcados, con clave por mes (`id_AAAA-MM`, `-1`/`-2` por quincena, `_u` si es único)
- `moves` gastos e ingresos. Un ingreso con `pending` todavía no se cobró
- `debts` deudas (`prestamo`, `persona`, `fiado`), `dpay` abonos, `fia` compras apuntadas en un fiado
- `metas` metas (`on` = ahorrando de verdad), `aho` plata apartada o sacada (negativa)
- `lims` límites por quincena: `{ cat, amount }` o `{ debt, amount }` (un fiado)
- `cfg.main.closed` salario de la última quincena revisada
- `cats` categorías propias; con `who` guardan a quién se le compra

## Decisiones
- Pago el 15 y el 28; si cae fin de semana, el viernes anterior. Los feriados no cuentan.
- La quincena empieza sola en la fecha de pago. Inicio muestra sin tocar nada cuánto va a quedar o faltar con el próximo salario. "Me pagaron antes" está solo en Pagos, para depósitos adelantados.
- Sobrantes y faltantes pasan a la quincena siguiente.
- **Fiado:** apuntar sube la deuda sin bajar la plata de hoy; pagar baja las dos. Por defecto se paga completo en cada salario.
- **Compra que se debe:** sale en el historial y como pago único. Resta una sola vez, al pagarla. No anotarla además como gasto.
- **Metas:** son una simulación hasta tocar "Empezar a ahorrar"; antes no afectan Pagos ni quincenas. Apartar a mano sí es plata real.
- **Ingreso extra sin cobrar:** nunca cuenta como dinero hasta marcar "Ya me pagaron".
- **Revisión de quincena:** tarjeta en Inicio que aparece sola y se puede saltar; nunca es obligatoria. El saldo real manda: lo que falta sin explicar queda como gasto en Otros, "Sin anotar", salvo la primera vez. En los primeros 5 días, lo olvidado se fecha en la quincena anterior.
- **Límites:** avisan antes de guardar y piden un segundo toque, no bloquean. Cuentan por fecha de compra aunque se deba; pagar no vuelve a contar. Una compra sin fecha no cuenta.
- **Reparto de un ingreso extra:** primero lo que falta en las próximas quincenas, después deudas sin fecha, después la mitad del resto a una meta. Todo se puede cambiar.
- **Gasto por día de la semana** (`freq: 'semanal'`, `days` 0 a 6, `cat`): estimado, no se marca como pagado. Se resta por cada día que falta; lo anotado ese día en su categoría lo reemplaza y, si el día pasa sin gastar, queda libre solo. No entra en el gasto diario promedio.
- Cada pago se edita desde su fila (nombre y monto). Lo ya marcado como pagado solo cambia si es un pago único.
- Sin gasto diario escrito, la app no afirma que alcanza ni recomienda montos: sería demasiado optimista.
- Inicio muestra primero el resumen de la quincena; Anotar es un botón fijo que abre una hoja (gasto, fiado o ingreso extra). Antes el campo de monto iba arriba; la persona pidió cambiarlo.
- El repositorio sigue público para conservar la dirección de la app (decisión de la persona). Por ahora Chrome instala la PWA; el APK queda para después.

## Diseño
Seguir `DESIGN.md` (billetes de colón): azul libre o acción, naranja deudas, rojo vencido o falta, amarillo hoy o justo, verde pagado. Máximo un billete por pantalla, botones de 48 px o más, errores junto al campo, sin guiones largos en textos visibles, tema claro y oscuro. Revisar a 320 y 375 px que nada se desborde.

## Pendientes
- Probar la instalación en un Android real.
- El respaldo no va cifrado.
- Cuando la persona diga que la app ya le gusta: generar un APK con GitHub Actions. Ventaja real sobre la PWA: avisos de pago sin internet. La llave de firma va en los secretos de GitHub, nunca en el repositorio.

## Últimos cambios
- **2026-12-24:** gastos fijos por día de la semana, como el transporte a la oficina.
- **2026-12-24:** revisión de quincena, límites con aviso, reparto de ingresos extra y edición directa de cada pago.
- **2026-12-24:** Inicio muestra cómo queda el próximo salario; se quitó el botón "Ya me depositaron".
- **2026-12-24:** Inicio reordenado: resumen primero y botón fijo Anotar.
- **2026-12-24:** metas como simulación; ingresos extra y vista "Mes a mes"; compras que se deben en el historial; este archivo de contexto.
- **2026-12-24:** fiado con historial mensual, metas de ahorro, aviso "Lo que viene" y lista de gastos que se olvidan.
- **2026-12-24:** primera versión publicada: PWA sin conexión, deudas, "¿Me alcanza?", respaldo y rediseño.
