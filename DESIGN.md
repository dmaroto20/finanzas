# Diseño: billetes de colón

El color identifica el tipo de dinero, como en los billetes. No es decoración: cada color tiene un solo trabajo.

| Billete | Color | Significa |
|---|---|---|
| ₡1.000 | rojo | vencido, falta dinero, no alcanza |
| ₡2.000 | azul | dinero libre, salario y acción principal |
| ₡5.000 | amarillo | hoy, justo, recordatorios |
| ₡10.000 | verde | pagado, sí alcanza |
| ₡20.000 | naranja | deudas |

Todo lo demás es neutro. Los valores exactos están al inicio de `css/app.css`.

## Reglas
- **Billete (`.bill`)**: campo de color sólido con una roseta de líneas finas a la derecha. Máximo uno por pantalla, para el dato que responde la pregunta de esa pantalla. Cambia de color según el estado.
- **Fecha (`.day`)**: bloque con día y mes al inicio de cada pago. Toma el color del estado; el texto siempre lo repite.
- **Radio**: 12 px en todo; círculo solo para marcar pagos.
- **Letra**: la del sistema. Garantiza el símbolo ₡ y números alineados sin descargar nada.
- **Tema**: sigue al teléfono, porque se usa en la calle y de noche.
- **Formularios**: abren desde abajo. El error aparece junto al campo.
- **Movimiento**: solo el monto libre se mueve, al cambiar.

- **Límite (`.bar.limit`)**: azul mientras alcanza, amarillo desde 80 %, rojo al pasarse. El texto siempre dice cuánto queda.

## Inicio
Responde primero "¿cómo voy?". En orden: billete de la quincena (libre, por día, entró, gastaste, por pagar), la revisión de quincena solo cuando toca, cómo queda el próximo salario con su desglose (las quincenas siguientes, plegadas), límites, próximos 3 pagos, resumen del mes. El reparto y los movimientos van plegados.
Anotar es un botón fijo abajo a la derecha, al alcance del pulgar. Abre una hoja con el monto y las categorías: tocar una categoría guarda.
