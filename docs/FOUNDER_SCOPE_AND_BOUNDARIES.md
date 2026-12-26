# Founder y Tenant — contrato funcional y límites de integración

**Estado:** definición confirmada por el propietario el 23-12-2026 y precisada el 23-12-2026. Founder y Tenant son dos modos/funciones del mismo repositorio Bvelt Radar. Este documento fija su semántica de producto; no autoriza borrar datos, cambiar secretos ni alterar despliegues.

## 1. Estructura correcta

- **Bvelt Radar** es el repositorio/servicio que contiene ambas funciones: Founder y Tenant.
- **Bvelt** es la aplicación y el servicio para profesionales y pequeños negocios.
- **Tenant** es la función especializada de Radar que presta a Bvelt el servicio de prospección de clientes para cada negocio usuario.
- **Founder** es la función de Radar que prospecta para el fundador de Bvelt: encuentra posibles profesionales usuarios de Bvelt y puede investigarlos, calificarlos y escribirles para presentarles Bvelt.

Por tanto, Founder y Tenant comparten repositorio, pero no comparten objetivo comercial, destinatario ni ámbito de datos.

## 2. Tenant — conseguir clientes para los negocios que usan Bvelt

Tenant está conectado a Bvelt como servicio. Bvelt solicita/consume la capacidad Tenant para encontrar compradores, clientes potenciales y señales de demanda que correspondan al negocio autenticado.

Ejemplos:
- Un jardinero usa Bvelt; Tenant busca propietarios, administradores o empresas que necesiten jardinería.
- Un plomero usa Bvelt; Tenant busca personas o negocios que necesiten fontanería.

El oficio, los servicios, la ubicación y el contexto de búsqueda pertenecen al perfil Tenant autenticado y confirmado. Tenant no busca profesionales para venderles Bvelt: busca demanda para el profesional que ya utiliza Bvelt.

Bvelt, como aplicación, puede tener otras capacidades de búsqueda; Tenant es el servicio especializado de Radar para esta función de adquisición de clientes.

## 3. Founder — conseguir usuarios para Bvelt

Founder busca profesionales y pequeños negocios —jardineros, plomeros/fontaneros, electricistas, HVAC, paisajistas, control de plagas y otros trades— que podrían convertirse en usuarios de Bvelt.

Founder trabaja para el fundador de Bvelt: descubre, investiga y califica esos negocios/profesionales y puede escribirles/contactarlos para presentarles Bvelt, conforme a las reglas de aprobación, consentimiento, entregabilidad y outreach del sistema.

Founder:
- No busca clientes finales para esos profesionales.
- No trabaja para un Tenant ni representa el perfil de negocio de un usuario de Bvelt.
- No es una capacidad, pantalla, feature ni servicio de la aplicación Bvelt para sus clientes.
- No está conectado funcionalmente a Bvelt como servicio de prospección Tenant ni debe alimentar la experiencia, los leads o los datos privados de un Tenant.

## 4. Regla de dirección de búsqueda

- **Tenant:** profesional que ya usa Bvelt → Radar busca compradores/personas que necesitan su servicio → las oportunidades se entregan al ámbito de ese Tenant en Bvelt.
- **Founder:** Bvelt/fundador → Radar busca profesionales que podrían adoptar Bvelt → Founder investiga y puede escribirles al fundador/por cuenta del fundador.

La dirección no se infiere solo del nombre del oficio. Debe determinarse por el modo explícito (tenant o founder) y por el objetivo comercial.

## 5. Separación de datos, resultados y métricas

1. Los prospectos Founder son posibles usuarios de Bvelt; no son clientes finales de un Tenant.
2. Los prospectos/oportunidades Tenant son compradores potenciales del servicio del negocio usuario; no son candidatos de adquisición de Bvelt por defecto.
3. No mezclar prospectos Founder con compradores Tenant ni sus métricas, scoring, aprendizaje, presupuestos, contactos, consentimientos, outreach o resultados.
4. No presentar un prospecto Founder como usuario de Bvelt hasta que exista onboarding real, autenticado y consentido. Descubrirlo, investigarlo o escribirle no equivale a signup, activación, uso ni conversión.
5. No exponer a un Tenant datos, listas, historial, actividad o resultados de Founder ni de otro Tenant.
6. Mantener la separación de autorización/realm en cada lectura, escritura, job, callback, sincronización y entrega.

## 6. Nota importante: compartir repositorio no equivale a conectar productos

El código de Radar contiene configuración heredada y explícita para integraciones distintas, incluyendo:
- BVELT_TENANT_INGEST_URL / BVELT_TENANT_INGEST_KEY: puente Tenant hacia el endpoint de observaciones Tenant de Bvelt.
- BVELT_INGEST_URL / BVELT_INGEST_KEY: integración Founder histórica hacia el endpoint global de observaciones/BEM.

La existencia de esta segunda integración es una conexión técnica de ingestión a nivel de infraestructura, pero **no cambia el contrato funcional**: Founder no presta el servicio de Bvelt, no está conectado al flujo Tenant y no debe entregar sus prospectos a la app como leads de los negocios usuarios. No afirmar que no existe ninguna conexión técnica mientras ese flujo siga presente en código/configuración o producción.

Antes de retirar, mantener o rediseñar el puente global Founder→BEM, hay que inspeccionar el endpoint receptor, los datos realmente escritos, el uso de BEM y los despliegues actuales. No desactivar ni borrar ese plumbing sin verificar dependencias y documentar el impacto. La integración Tenant debe permanecer separada y ligada a identidad Tenant verificada.

## 7. Ejemplos de clasificación

| Caso | Modo correcto | Motivo |
|---|---|---|
| Jardinero usuario de Bvelt busca propietarios que necesitan cortar césped | Tenant | Busca clientes para el negocio usuario |
| Plomero usuario de Bvelt busca administradores con problemas de fontanería | Tenant | Busca demanda para su servicio |
| Founder busca jardineros que podrían adoptar Bvelt | Founder | Adquisición de usuarios para Bvelt |
| Founder busca plomeros/electricistas/HVAC y les escribe para presentar Bvelt | Founder | Prospección y outreach del fundador |
| Un prospecto Founder se convierte automáticamente en lead de un jardinero Tenant | Incorrecto | Confunde posible usuario de Bvelt con comprador del Tenant |

## 8. Instrucción obligatoria para agentes y cambios futuros

Antes de modificar targeting, prompts, scoring, UI, métricas, research, outreach, ingestión o contratos de datos, declarar:
- ¿La operación es Founder (adquisición de usuarios para Bvelt) o Tenant (adquisición de clientes para un negocio usuario)?
- ¿El resultado es un proveedor profesional candidato a usar Bvelt o un comprador que necesita un servicio?
- ¿Quién es el destinatario/propietario del resultado?
- ¿Qué realm, identidad autenticada y contrato de datos autorizan su lectura o escritura?
- ¿La ruta de datos termina en el sistema interno de Founder/BEM o en el ámbito Tenant de Bvelt?

Si el modo, destinatario, dirección o realm no están claros, detener esa operación concreta y revisar el contrato; no adivinar. Esta definición complementa AGENTS.md y los contratos técnicos existentes; no crea un roadmap paralelo.


## 9. Runtime configuration clarification — 2026-12-25

Founder global BEM observation delivery currently uses `BVELT_INGEST_URL` plus `RADAR_SERVICE_KEY` fallback. Radar source still supports the legacy optional `BVELT_INGEST_KEY` override, but Cloudflare settings read-back did not show that binding. The Bvelt receiver `POST /api/radar/observations` authenticates specifically against Bvelt's `RADAR_SERVICE_KEY` and rejects Tenant-mode payloads.

This is a technical Founder→global-BEM observation path only. It does not convert Founder prospects into Tenant leads or give Founder access to Tenant CRM. Secret values were not read, and matching key equality / a live ingest receipt were not verified. See Radar `AGENTS.md §40` for the current names-only binding snapshot and the follow-up to separate the bidirectional shared service credential safely.



## 10. Release acceptance boundary — 2026-12-26

A deployed Worker is not proof of a customer-ready Founder or Tenant flow. Before enabling either mode for a real pilot, verify the exact mode, authenticated realm, ownership, result evidence, manual approval, write receipt/read-back and failure recovery in an isolated environment.

- Founder acceptance: refreshed mission/ranking; actionable prospect with source evidence; manual preflight and owner approval; no automatic outreach by default; global BEM receipt/read-back only.
- Tenant acceptance: authenticated canonical Tenant; niche-consistent candidates; no Founder prospect leakage; Tenant BEM receipt/read-back under the same `tenantUid + businessId`.
- Shared `RADAR_SERVICE_KEY` fallback used by Founder ingest and Bvelt→Radar service calls is a documented credential-separation risk. Any dedicated Founder credential requires dual-key compatibility, tests, rollback and coordinated deployment. No ad-hoc secret rotation.
- Current runtime/version and open acceptance gates: `docs/PLAN_FOUNDER_TENANT_FIRST_CUSTOMER_2026-12-26.md`.
