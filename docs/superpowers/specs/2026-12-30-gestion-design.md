# Gestión de ShopEat: acceso, roles, inventario y facturación

**Por qué:** la web es solo escaparate. Hace falta que el dueño cambie productos y precios sin tocar código, que cada persona del equipo vea solo lo suyo y que haya facturas con las que saber qué se vende y qué queda.

**Pedido por el dueño**
- ADMINISTRADOR: todo (productos, precios, fotos, inventario, usuarios y roles), en una vista fácil de entender.
- MODERADOR: solo descripción y fotos de los productos.
- EMPLEADO: solo el inventario.
- Facturación aparte: suma todo lo facturado por producto y sirve para consultar qué hay.
- La web se lee natural y se entiende entera.

**Enfoque elegido:** un servidor propio en Node, sin dependencias, con SQLite (`node:sqlite`). En desarrollo va dentro de Vite; en producción, `npm start`.
- Descartado: servicio externo (Firebase, Supabase). Obliga a abrir una cuenta y deja los datos fuera.
- Descartado: guardar en el navegador. Los roles se saltarían con las herramientas del propio navegador.

**Decisiones mías**
- Dos páginas con el mismo acceso: `/admin/` (verde) y `/facturacion/` (naranja).
- Facturar es del administrador. Puede dárselo a otra persona con una casilla, sin cambiarle el rol.
- Las existencias empiezan «sin contar»: no se inventan cifras y no bloquean la venta hasta el primer conteo.
- La caja de 6 descuenta 6 galletas del mismo inventario.
- Los productos se retiran, no se borran: las facturas antiguas los siguen citando.
- Una factura no se edita ni se borra: se anula, con motivo, y conserva su número.
- El precio lo pone el servidor. Dinero en céntimos enteros. Precios con impuesto incluido; el porcentaje empieza en 0 y lo fija el administrador.
- El primer administrador lo crea el dueño, con su propia contraseña: en `/admin/` solo desde este equipo en desarrollo, o con `npm run crear-admin`.

**Fuera:** cobro en línea, pedidos desde la web y facturación fiscal homologada.
