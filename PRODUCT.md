# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Una sola persona en Costa Rica, en su teléfono Android. La abre sobre todo para anotar un gasto rápido, y después para saber cuánto le queda y qué pago sigue.

## Product Purpose
Saber cuánto dinero queda libre hasta el próximo salario, llevar pagos y deudas, y decidir si una compra alcanza sin afectar las próximas quincenas.

## Positioning
Piensa en quincenas, no en meses: paga el 15 y el 28, o el viernes anterior si caen en fin de semana, y arrastra lo que sobra o falta.

## Operating Context
PWA instalada, usada con una mano, a menudo sin internet. Los avisos se crean en Google Calendar.

## Capabilities and Constraints
- HTML, CSS y JavaScript sin frameworks ni dependencias.
- Los datos viven solo en el teléfono (IndexedDB). Respaldo manual en JSON, sin cifrar.
- Montos en colones; se aceptan dólares con tipo de cambio escrito a mano.
- Los cálculos están en `js/calc.js` y no se tocan por razones visuales.

## Brand Commitments
Español de Costa Rica con voseo. Frases cortas y directas, sin regaños por el dinero.

## Product Principles
- Anotar un gasto toma dos pasos: monto y categoría.
- Toda acción que cambia datos se puede deshacer.
- La app nunca dice que alcanza si le falta información para saberlo.
- Nada sale del teléfono sin que la persona lo pida.

## Accessibility & Inclusion
Contraste AA en ambos temas, controles de 48 px, y el color siempre acompañado de texto.
