# Founder — alcance, propósito y límites frente a Bvelt

**Estado:** aclaración de producto confirmada por el propietario el 23-12-2026. Este documento fija la semántica del producto; no autoriza cambios de runtime, borrado de datos ni desactivación de integraciones existentes.

## 1. Los dos mercados son distintos

### Bvelt (la aplicación)
Bvelt es el producto que utiliza un profesional o pequeño negocio para conseguir y gestionar oportunidades de clientes.

Ejemplo: un jardinero utiliza Bvelt para encontrar personas, hogares, administradores o empresas que necesitan jardinería. Un plomero utiliza Bvelt para encontrar personas que necesitan fontanería.

### Radar Tenant (prospección para el usuario de Bvelt)
Tenant descubre compradores, clientes potenciales y señales de demanda para el negocio que ya utiliza Bvelt. El oficio, servicios y territorio proceden del perfil Tenant autenticado y confirmado.

Ejemplo: para un jardinero Tenant, buscar propietarios o administradores que necesiten mantenimiento de jardines. No buscar jardineros para venderles Bvelt.

### Founder (adquisición de usuarios para Bvelt)
Founder es una herramienta interna e independiente de prospección comercial. Busca profesionales y pequeños negocios —jardineros, plomeros/fontaneros, electricistas, HVAC, paisajistas, control de plagas y otros trades— que podrían beneficiarse de Bvelt, para que el fundador pueda identificarlos, investigarlos y, si procede, establecer contacto y presentarles Bvelt.

Founder **no** busca clientes finales para esos profesionales. Tampoco es una función de la aplicación Bvelt, un servicio contratado por sus usuarios, un Tenant ni una parte del flujo de trabajo de un negocio que usa Bvelt.

## 2. Regla de dirección de búsqueda

- **Tenant:** proveedor que usa Bvelt → busca compradores/personas que necesitan su servicio.
- **Founder:** Bvelt como producto → busca proveedores/profesionales que podrían convertirse en usuarios de Bvelt.

La dirección de búsqueda no se puede inferir solo del nombre del oficio. Debe determinarse por el modo explícito (tenant o founder) y por el objetivo de negocio correspondiente.

## 3. Límites de producto y datos

1. Founder es una herramienta interna de adquisición; no debe aparecer como capacidad, pantalla, feature o servicio de la app Bvelt para sus clientes.
2. Founder no representa a un Tenant, no utiliza el perfil de un jardinero/plomero como objetivo de demanda y no debe crear oportunidades de clientes finales para ese profesional.
3. Los prospectos Founder son profesionales que podrían comprar/adoptar Bvelt. No son clientes, usuarios activos, tenants ni leads de los tenants por el mero hecho de haber sido descubiertos o contactados.
4. No mezclar prospectos Founder con compradores Tenant, ni sus métricas, scoring, aprendizaje, presupuestos, contactos, consentimientos o resultados.
5. No presentar un prospecto Founder como usuario de Bvelt hasta que exista un onboarding real, autenticado y consentido. La investigación o el contacto no equivalen a signup, activación, uso ni conversión.
6. Mantener Founder reemplazable y subordinado en prioridad técnica/comercial a la experiencia y capacidad pagada Tenant de Bvelt.

## 4. Aclaración sobre infraestructura heredada

El repositorio y los registros históricos pueden contener referencias a FOUNDER, TENANT, BVELT_INGEST_URL, BEM, claves de servicio o pipelines compartidos. Esas referencias no cambian la definición de producto anterior ni convierten Founder en una función de Bvelt.

Antes de afirmar que no existe ninguna conexión técnica, modificar endpoints, retirar secretos, cambiar ingestión o separar Workers/D1, hay que inspeccionar el código y los despliegues actuales. Cualquier integración heredada debe evaluarse explícitamente: no puede introducir prospectos Founder en datos privados de un Tenant ni convertir Founder en dependencia de la app. No eliminar ni alterar plumbing existente basándose únicamente en esta aclaración semántica.

## 5. Ejemplos de clasificación

| Caso | Modo correcto | Motivo |
|---|---|---|
| Jardinero busca propietarios que necesitan cortar césped | Tenant | Busca clientes para el negocio usuario |
| Plomero busca administradores con problemas de fontanería | Tenant | Busca demanda para el servicio del usuario |
| Founder busca jardineros que podrían usar Bvelt | Founder | Adquisición de usuarios para Bvelt |
| Founder busca plomeros/electricistas/HVAC para presentarles Bvelt | Founder | Adquisición de usuarios para Bvelt |
| Jardinero encontrado por Founder es tratado como cliente final del Tenant de otro jardinero | Incorrecto | Confunde proveedor candidato a usuario con comprador del Tenant |

## 6. Instrucción para agentes y cambios futuros

Antes de modificar targeting, prompts, scoring, UI, métricas, research, outreach o contratos de datos, responder explícitamente:

- ¿Estamos buscando usuarios potenciales de Bvelt (Founder) o clientes potenciales del negocio usuario (Tenant)?
- ¿El resultado es un proveedor profesional o un comprador que necesita un servicio?
- ¿A qué realm pertenece y qué datos puede tocar?

Si el modo, la dirección de búsqueda o el realm no están claros, detener esa operación concreta y revisar el contrato; no adivinar. Esta aclaración complementa las reglas técnicas de AGENTS.md y no crea un roadmap paralelo.
