# Watchtower

Siga las actualizaciones de contenedores hechas por [Watchtower](https://containrrr.dev/watchtower/) y lánzelas desde Gladys: cuántos contenedores se revisaron, actualizaron o fallaron en la última pasada, escenas cuando termina una pasada o cuando Watchtower deja de responder, y un botón «Actualizar ahora» en el panel.

La integración habla con Watchtower únicamente en su red local, mediante su API HTTP. Nada pasa por Internet.

## Preparar Watchtower

Watchtower debe exponer su API HTTP. Añada estas variables al contenedor de Watchtower y publique su puerto 8080:

| Variable                             | Valor                    | Por qué                                                                                  |
| ------------------------------------ | ------------------------ | ---------------------------------------------------------------------------------------- |
| `WATCHTOWER_HTTP_API_METRICS`        | `true`                   | las cifras que lee Gladys (`/v1/metrics`)                                                |
| `WATCHTOWER_HTTP_API_UPDATE`         | `true`                   | las actualizaciones lanzadas desde Gladys (`/v1/update`)                                 |
| `WATCHTOWER_HTTP_API_TOKEN`          | un token aleatorio largo | protege la API: Gladys lo envía con cada petición                                        |
| `WATCHTOWER_HTTP_API_PERIODIC_POLLS` | `true`                   | mantiene las comprobaciones programadas: sin ella, la API de actualización las desactiva |

Por ejemplo, el Watchtower que actualiza el propio Gladys queda así:

```bash
docker run -d \
  --name watchtower \
  --restart=always \
  -p 8080:8080 \
  -e WATCHTOWER_HTTP_API_METRICS=true \
  -e WATCHTOWER_HTTP_API_UPDATE=true \
  -e WATCHTOWER_HTTP_API_PERIODIC_POLLS=true \
  -e WATCHTOWER_HTTP_API_TOKEN=sustituir-por-un-token-aleatorio-largo \
  -v /var/run/docker.sock:/var/run/docker.sock \
  containrrr/watchtower --cleanup --include-restarting
```

Genere el token con `openssl rand -hex 32`, por ejemplo. Mantenga el puerto 8080 en su red local: quien tenga el token puede lanzar actualizaciones.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Watchtower** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Dirección de Watchtower**: la dirección de la máquina donde funciona Watchtower, con el puerto, p. ej. `http://192.168.1.10:8080`. Use la dirección de red de la máquina, no `localhost`: la integración funciona en su propio contenedor.
- **Token de API**: el valor de `WATCHTOWER_HTTP_API_TOKEN`.
- **Intervalo de actualización**: frecuencia de lectura de las cifras, en segundos (5 minutos por defecto, 1 minuto como mínimo).

Guarde y haga clic en **Probar la conexión**: el mensaje indica los contenedores revisados en la última pasada, o qué falla (dirección, token, API desactivada). El botón **Actualizar los contenedores** lanza una actualización enseguida, de todos los contenedores o solo de las imágenes indicadas (`nginx, redis`). Espera a Watchtower hasta 100 segundos; una actualización más larga continúa en segundo plano.

## Dispositivo

En **Descubrir**, añada el dispositivo **Watchtower**. Sus funciones siguen las cifras de Watchtower, con historial:

- contenedores revisados, actualizados y fallidos en la última pasada;
- pasadas desde el inicio de Watchtower y pasadas omitidas (una pasada seguía en curso).

## Escenas y paneles

**Disparadores de escena**

- **Pasada de Watchtower terminada**: Watchtower terminó de revisar los contenedores. Filtro por resultado (nada que actualizar, contenedores actualizados, algunas actualizaciones fallaron). Variables: resultado, contenedores revisados, actualizados y fallidos. Ejemplo: enviar un mensaje cuando una actualización falla.
- **Watchtower en línea / sin conexión**: Watchtower dejó de responder, o vuelve a responder. Filtro por estado. Variables: estado y, sin conexión, el motivo (`unreachable`, `unauthorized`, `timeout`…).

**Acciones de escena**

- **Actualizar los contenedores**: pide a Watchtower que actualice ahora, todos los contenedores o las imágenes indicadas. Salidas: actualización terminada (sí/no: no cuando Watchtower sigue trabajando tras 100 segundos), contenedores revisados, actualizados y fallidos. La pasada lanzada por una escena no dispara «Pasada terminada»: una escena no puede entrar en bucle.
- **Leer el estado de Watchtower**: lee las cifras ahora para las siguientes acciones de la escena. Salidas: Watchtower en línea, contenedores revisados, actualizados y fallidos en la última pasada, pasadas desde el inicio.

**Widget del panel**

El widget **Watchtower** muestra las cifras de la última pasada, la conexión, el resultado de la última pasada, los contadores de pasadas y un botón **Actualizar ahora** (con confirmación).

## Bueno saber

- Watchtower solo da las cifras de su **última** pasada, no los nombres de los contenedores. Cuando hay varias pasadas entre dos lecturas, Gladys ve la última.
- Cuando Watchtower se reinicia, sus contadores vuelven a cero: no se emite ningún evento por ello.
- Watchtower hace una actualización a la vez: una actualización de todos los contenedores pedida mientras otra está en curso la omite Watchtower.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-watchtower/issues).
