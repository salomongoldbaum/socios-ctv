# Guía de instalación: Actualización de registro de socios

Club de Tiro Vitacura · versión 1.0.0

Son cuatro partes. La 1 y la 2 se hacen una sola vez y toman unos 20 minutos.

---

## 1. Conectar el Gmail del club (desde un computador)

Con esto la app puede enviar los códigos desde **clubdetirovitacura@gmail.com**. La clave del Gmail nunca se escribe en la app.

1. En un computador, inicie sesión en **clubdetirovitacura@gmail.com** y abra **script.google.com**.
2. Haga clic en **Nuevo proyecto**. Arriba a la izquierda, cambie el nombre a `Correos app socios`.
3. Borre todo lo que aparece en el editor y pegue el contenido completo del archivo **`app-script/Code.gs`**. Luego guarde con el ícono del disquete.
4. En la barra de arriba, elija la función **`configurar`** y presione **Ejecutar**.
   - Google pedirá permiso: **Revisar permisos**, elija la cuenta del club, **Configuración avanzada**, **Ir a Correos app socios** y **Permitir**. El único permiso que pide es "enviar correo electrónico en su nombre".
   - Abajo, en el registro, aparece **LLAVE SECRETA: …**. Cópiela y guárdela.
5. Arriba a la derecha, haga clic en **Implementar** y luego en **Nueva implementación**.
   - En el engranaje, elija el tipo **Aplicación web**.
   - En "Ejecutar como", elija **Yo (clubdetirovitacura@gmail.com)**.
   - En "Quién tiene acceso", elija **Cualquier usuario**. Esto es necesario para que la tablet pueda llamarlo. Sin la llave secreta, nadie puede enviar nada.
   - Presione **Implementar** y copie la **URL de la aplicación web**, que termina en `/exec`.

Google permite unos 100 correos al día desde una cuenta Gmail normal. Como cada socio recibe 2 correos, alcanza para unos 50 socios al día.

## 2. Instalar la app en la tablet

**iPad**
1. Abra **Safari** y entre a **https://salomongoldbaum.github.io/socios-ctv/**.
2. Toque el botón **Compartir** (el cuadrado con la flecha hacia arriba) y elija **Agregar a pantalla de inicio**, y luego **Agregar**.
3. Abra la app desde el nuevo ícono **Socios CTV**.

**Tablet Samsung**
1. Abra **Chrome** y entre a **https://salomongoldbaum.github.io/socios-ctv/**.
2. Toque el menú **⋮** y elija **Instalar app** (o **Agregar a pantalla de inicio**).
3. Abra la app desde el nuevo ícono.

**Importante:** use siempre la app desde el ícono, no desde el navegador. Los datos quedan guardados en esa app y en esa tablet.

## 3. Primera configuración en la app

1. La primera vez, la app pide crear la cuenta del **administrador**: su nombre, un usuario y una clave de al menos 10 caracteres.
2. Aparece un **código de recuperación**. Anótelo en papel y guárdelo en la caja fuerte. Si se pierde la clave del administrador, es la única forma de recuperar la base: nadie más puede abrirla, tampoco quien hizo la app.
3. En **Configuración**, pegue la URL del paso 1 en "Dirección del script" y la llave secreta en "Llave secreta". Presione **Guardar** y luego **Enviar correo de prueba**. Debería llegar un correo a la cuenta del club.
4. En **Usuarios**, cree a cada funcionario. La app genera una clave temporal que usted le entrega en persona, y el funcionario la cambia la primera vez que entra.
5. En **Importar / exportar**, puede subir el libro del club en Excel. La única columna obligatoria es **RUT**; también se leen las columnas **N° socio**, **Tipo** y **Vencimiento**.
6. Presione **Abrir autoservicio**. La tablet queda lista para los socios.

## 4. Bloquear la tablet en la app (modo kiosko)

Así el socio no puede salir de la app ni usar la tablet para otra cosa.

**iPad: Acceso Guiado**
1. Vaya a Ajustes, luego Accesibilidad, luego **Acceso Guiado**, actívelo y defina un **código** que solo conozca el personal.
2. Abra la app y presione **3 veces seguidas el botón lateral** (o el botón de inicio). Luego toque **Iniciar**.
3. Para salir, presione 3 veces el botón y escriba el código.
4. Recomendado: en Ajustes, Pantalla y brillo, Bloqueo automático, elija **Nunca** mientras esté en el mesón y deje la tablet conectada al cargador.

**Samsung: Fijar aplicación**
1. Vaya a Ajustes, luego Seguridad y privacidad, luego Más ajustes de seguridad, y active **Fijar aplicación** con la opción "Pedir PIN antes de dejar de fijar".
2. Abra la app y luego el botón de **Recientes** (las tres rayas). Toque el ícono de la app y elija **Fijar esta app**.
3. Para salir, mantenga presionados Atrás y Recientes, y escriba el PIN.

---

## Uso diario

- **En la mañana:** si la tablet se reinició, la app aparece **bloqueada**. Un funcionario debe entrar con su clave y presionar **Abrir autoservicio**.
- **Entrar al panel:** toque "Funcionarios" abajo a la derecha. El panel se cierra solo después de 3 minutos sin uso.
- **Validar un cupón:** en el panel, use "Validar cupón" y escriba el código que muestra el socio.
- **Cambios por revisar:** si alguien escribe un RUT que ya existe y no confirma el correo registrado, o usa un correo o teléfono de otro socio, el cambio no se guarda directo. Queda en "Por revisar" para que alguien lo apruebe o lo rechace.
- **Respaldo:** una vez por semana, el administrador debe ir a Importar / exportar y presionar **Descargar respaldo**, y guardar el archivo en un pendrive o en el computador del club. El archivo va cifrado.
- **Si un socio pide borrar sus datos:** el administrador abre su ficha y elige **Eliminar socio**. El plazo legal para hacerlo es de 30 días.
- **Excel exportado:** no va cifrado. Úselo solo cuando lo necesite y bórrelo después.

## Seguridad, en resumen

- La base queda cifrada con AES-256 dentro de la tablet, y la llave se protege con la clave de cada usuario.
- Cada persona entra con su propio usuario y clave. Después de 5 intentos fallidos, el acceso se bloquea por 15 minutos.
- Hay una bitácora de quién entró, qué buscó, qué exportó y qué cambió, y no se puede borrar desde la app.
- Si la tablet se pierde, los datos no se pueden leer sin una clave. Se restauran instalando la app en otra tablet y eligiendo **Restaurar respaldo**.
