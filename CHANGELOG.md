# Changelog de Ikis

## Próxima versión

- Al registrar un crédito se crean su categoría, su presupuesto del ciclo actual y su compromiso mensual. Las cuotas registradas consumen el presupuesto y los abonos extraordinarios reducen el capital.
- Desde Créditos se puede cambiar la cuota y ampliar el límite del ciclo actual para registrar cuotas adicionales. El presupuesto bloquea las cuotas que superan el disponible.
- Al cerrar el crédito se detienen los vencimientos. El presupuesto se pausa y la categoría se desactiva al terminar el ciclo, con el historial disponible.

## 2026-12-19 · Pagos, presupuestos y categorías

- En **Pagos**, cada compromiso recurrente tiene un botón **Editar** para abrir su formulario y acceder a **Desactivar**.
- El resumen fijo del dashboard muestra el **Presupuesto ejecutado**, que suma los gastos del ciclo actual en los presupuestos activos.
- **Configuración → Gestionar categorías** abre la pantalla de categorías y subcategorías.

## 2026-12-18 · Presupuestos en producción

- El lápiz de cada presupuesto activo permite editar su límite desde el dashboard. Al guardar, se actualizan el disponible de la categoría y el resumen.
- Capital, Presupuesto y Diferencia permanecen visibles en una franja fija al hacer scroll en el dashboard.
- Al pausar un presupuesto, sale del dashboard, deja de sumar al total y deja de bloquear gastos de su categoría. La pausa se mantiene entre ciclos y se conservan el límite y el historial.
- En **Presupuestos → Pausados** se puede reactivar un presupuesto con su último límite o ajustarlo. Los gastos ya registrados en el ciclo cuentan para el disponible.
- El despliegue aplicó la [migración de presupuestos](apps/backend/drizzle/migrations/0013_budget_pause.sql), que conserva activos los presupuestos existentes. [PR #1](https://github.com/jrgmonsalve/ikis/pull/1) · [Despliegue](https://github.com/jrgmonsalve/ikis/actions/runs/50366362328)

## 2026-12-16 · Cambios en desarrollo local

### Navegación, presupuestos y categorías

- **Pagos** tiene un acceso fijo en la barra inferior. Desde **Presupuestos → Gestionar categorías** se abre la lista de categorías.
- Cada presupuesto muestra cuánto queda disponible o en cuánto se superó el límite. **Editar límite** identifica la categoría cuyo monto se está modificando.
- Al crear un presupuesto o un compromiso de pago, se puede crear una categoría desde el selector. La nueva categoría queda seleccionada y el formulario conserva los datos ingresados.
- Las categorías se pueden desplegar para ver sus subcategorías. El menú de cada fila reúne las acciones de renombrar y borrar. Al agregar una subcategoría, el formulario identifica la categoría madre.

### Compromisos de pago

- La pantalla de Pagos agrupa los pendientes por orden de vencimiento y los distingue de los pagados este mes y los pagados por adelantado.
- Tocar el nombre de un compromiso abre su detalle para editarlo o deshacer el pago. Al crearlo, el formulario indica que el vencimiento es mensual, identifica la categoría como opcional y preselecciona la cuenta cuando solo hay una activa.

### Créditos

- El dashboard incluye **Créditos** debajo de **Cuentas**. Cada crédito muestra el avance del capital, el saldo pendiente, los intereses pagados, el total pagado y la próxima cuota.
- El alta registra el monto original, el saldo pendiente, la tasa mensual o anual, la cuota, la cuenta y el primer vencimiento. Al guardar se crea el compromiso mensual en Pagos. Editar la cuota o la cuenta del crédito actualiza ese compromiso.
- Para créditos en curso se pueden ingresar los intereses pagados antes de usar Ikis. Si se desconoce ese importe, la tarjeta identifica los intereses y el total pagado que corresponden al período desde el alta.
- **Pagar cuota** registra una salida de la cuenta, aplica a intereses el valor confirmado según el extracto y destina el resto al capital. **Abonar a capital** registra un pago extra independiente y conserva el estado de la cuota mensual. Ambas acciones muestran el saldo resultante antes de guardar.
- El historial permite deshacer un pago y restablecer los saldos y el vencimiento que correspondan. Con el capital en cero, se puede confirmar que los intereses están saldados y cerrar el crédito para detener los vencimientos.

### Verificación local

- Se aplicó a D1 local la [migración de créditos](apps/backend/drizzle/migrations/0012_loans.sql).
- Pasaron 243 pruebas del backend y 45 del frontend, la comprobación de tipos de ambas aplicaciones y la compilación del frontend.
