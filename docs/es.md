# iAlarm (Antifurto365)

Arme, desarme y supervise su central de alarma iAlarm / Antifurto365 desde Gladys, a través de su red local.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **iAlarm (Antifurto365)** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** y rellene:

- **Dirección IP de la central**: dirección local de la central (asígnele una IP fija en su router);
- **Puerto de la central**: 18034 salvo cambio;
- **Intervalo de actualización**: frecuencia de lectura de la central (30 s por defecto, mínimo 10 s).

El botón **Probar la conexión** comprueba la dirección. La central se contacta directamente en su red (sin cuenta ni nube). No mantenga abierta la app móvil de iAlarm al mismo tiempo: la central admite pocas conexiones simultáneas.

## Uso

Abra la pestaña **Descubrimiento** y añada la central (se identifica por su dirección MAC). Ofrece tres funciones:

- **Armada** (interruptor): activado arma la central (ausente), desactivado la desarma;
- **Modo**: desarmada, armada (ausente) o armada (en casa);
- **Alarma activada**: activo cuando una central armada tiene una zona en alarma.

El estado se lee de la central en cada intervalo de actualización y tras cada comando.

## Escenas y paneles

**Disparadores**: _Estado de la alarma cambiado_ (filtro por el nuevo estado), _Alarma activada_ y _Central inaccesible_ (tras tres lecturas fallidas).

**Acciones**: armar (ausente), armar (en casa), desarmar, cancelar la alarma, leer el estado. Cada una devuelve el `status` resultante.

**Widget**: _Alarma_ muestra el estado (verde desarmada, azul armada, rojo alarma) con botones para armar, desarmar y cancelar la alarma.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-ialarm-antifurto365/issues).
