# AGENTS.md — Bvelt Radar

## 1. Fuente canónica y alcance
- Plan único activo: https://github.com/rayleblanc/LocalFlowPro/blob/main/docs/MASTER_PLAN_BVELT_ECOSYSTEM_2026-12-10.md
- Archivo íntegro anterior: docs/archive/MASTER_PLAN_LEGACY_2026-11-26.md en LocalFlowPro; referencia histórica, no roadmap activo.
- Este archivo define ownership y reglas operativas de Radar. No crear otro roadmap.
- Repositorio: rayleblanc/bvelt-radar. El producto Bvelt vive en rayleblanc/LocalFlowPro.
- No incorporar remesas/remittance, Trust-Stack, VOLT ni otros proyectos/Workers.

## 2. Misión y jerarquía
Radar Tenant es una capacidad principal y pagada de Bvelt: inteligencia comercial por servicios, compradores, relaciones, territorio y señales de demanda. No debe reducirse a directorio o lista de prospects.
Radar Founder es una herramienta interna reemplazable para captar clientes de Bvelt; mantenerla simple y fiable, sin desplazar Tenant/BEM/Brain.
Radar descubre y conserva evidencia original; BEM en LocalFlowPro es memoria canónica; Brain decide; Bvelt muestra y ejecuta bajo policy.

**Dirección de prospección — contrato no negociable:**
- **Tenant:** trabaja para el profesional autenticado que ya usa Bvelt y busca compradores/clientes que necesiten los servicios de ese profesional, usando exclusivamente su perfil, territorio y contexto confirmados.
- **Founder:** trabaja para el fundador de Bvelt y busca profesionales/pequeños negocios que podrían adoptar Bvelt; puede investigarlos y preparar/contactarles conforme a las políticas de outreach.
- Founder no busca clientes finales para los profesionales, no es un servicio de Bvelt para tenants y sus prospectos no se convierten en leads/oportunidades Tenant. Tenant no prospecta profesionales para vender Bvelt.
- Compartir repositorio, tablas o infraestructura no autoriza compartir identidad, resultados, presupuestos, métricas, contactos, consentimiento, aprendizaje ni acciones. Un prospecto Founder solo es usuario Bvelt después de onboarding autenticado y consentimiento.
- Contrato ampliado: [docs/FOUNDER_SCOPE_AND_BOUNDARIES.md](docs/FOUNDER_SCOPE_AND_BOUNDARIES.md).

## 3. Separación de realms
- FOUNDER, TENANT y PROSPECT/PUBLIC separados en identidad, D1 rows, keys, budgets, caches, metrics, claims, contacts, suppression, actions y learning.
- Tenant/owner/realm se resuelven desde auth/profile/business verificados por servidor. Nunca confiar en tenant_id, ownerUid, businessId o role enviado por cliente.
- No mezclar tenants ni atribuir prospects históricos a un tenant por similitud de nombre, trade o ciudad.
- DEMO/public/prospect research no se convierte en BEM evidence/outcome de Tenant sin owner binding y contrato autenticado.

## 4. Tenant profile y ciclo de oportunidad
El perfil versionado debe contener owner identity, trade/subtrades, services, capabilities, service areas, geografía, país/región/ciudad, ICP, buyer segments, exclusiones, idioma, IANA timezone, verification, provenance, snapshot version/hash y correlation/idempotency IDs.
Perfil incompleto produce PENDING_CONFIGURATION; no crear misión genérica ni inferir ciudad/servicio/cobertura. Sanitize persisted target arrays before ranking or enqueueing: discard null, blank, and non-string city/trade values; `startProspectingRun` must reject incomplete city+trade pairs before creating Queue jobs. The historical 2026-11-09 Naples job with a missing trade is not replayable and must not be reactivated.
Ciclo requerido:
profile confirmado → discovery → source evidence → entity resolution → opportunity/relationship → D1 durable → authenticated BEM ingest → {ok:true} → receipt/read-back → UI → action eligibility → outcome → learning.
HTTP 2xx sin aceptación JSON explícita no es receipt.

Cada oportunidad conserva:
- canonical/external entity identity, aliases, duplicates y conflicts;
- relationship_type y service_fit;
- source URL, published/observed/retrieved timestamps, freshness, method/version, confidence, coverage y limitations;
- buyer_fit, timing_signal, evidence_refs, missing_evidence y suggested_next_step;
- contactability, channel_readiness, policy_eligibility y send eligibility como dimensiones separadas.
No fabricar contactos, nombres, dirección, website, fit, intención, ingresos ni señales.

## 5. Inteligencia de mercado y fuentes
- Market universe configurable; nunca hardcodear ciudades/países/nichos como defaults universales.
- Overture Places/GERS: fuente candidata de POIs/taxonomía e ID externo; validar cobertura, freshness, schema y licencia/lineage por fuente. GERS no reemplaza identidad interna BEM.
- Foursquare OS Places: contraste/enriquecimiento después de medir calidad; coincidencia entre datasets con upstream compartido no cuenta como independencia.
- OSM/Overpass/Nominatim/Photon: fuentes auxiliares, límites, fair use, cache, atribución y ODbL. Instancias públicas no son SLA ni API masiva.
- Permits/tenders/procurement: señales potenciales de alta intención, específicas por jurisdicción y fuente. No inferir universalidad.
- H3: territorios/celdas/spatial joins; no routing ni travel time.
- Entity resolution: normalización, exact keys, blocking, multi-metric similarity, MATCH/NO_MATCH/REVIEW_REQUIRED. No fuzzy merge automático.
- Fuse/Talisman/MiniSearch solo con benchmark/corpus acotado; SQL indexes/FTS primero.
- No contar mirror/repeated fetch/records derivados como evidencias independientes.
- Respetar ToS, robots, privacy, licensing, attribution, rate limits, SSRF y source policies. robots.txt no es autorización legal.

## 6. Opportunity intelligence
Radar Tenant debe identificar compradores directos, referral partners, prescribers, complementary providers, property/facility managers, GCs/CMs, HOAs, institutional buyers y procurement/project opportunities según el perfil del tenant.
Conservar las familias de señales EXPLICIT_DEMAND, PAIN, WORKAROUND, SWITCHING y TIMING.
Separar:
- buyer/opportunity fit;
- evidence confidence/freshness;
- contactability;
- channel readiness;
- policy/send eligibility.
No descartar automáticamente por score bajo, falta de canal o datos incompletos; usar NEEDS_ENRICHMENT/UNKNOWN/LOW_PRIORITY/REVIEW cuando proceda.
Provider 401/403/429/5xx/timeout, source degraded, coverage gap o ausencia de datos no son cero oportunidades ni ausencia universal.
El ranking debe explicar servicio/relación, evidencia, momento, incertidumbre, esfuerzo y siguiente paso.

## 7. Seguridad y outreach
- Founder auto-outreach permanece false salvo cambio explícito y policy aprobada.
- No outreach Tenant/Founder sin lawful basis/jurisdiction, consent cuando aplique, opt-out/suppression, sender readiness, quiet hours IANA, frequency caps, budget, cooldown, idempotency y owner approval cuando corresponda.
- Owner approval no sustituye base legal ni consentimiento.
- Email webhook: Svix raw-body signature, timestamp/replay protection e idempotencia por provider event ID. Los eventos de entrega deben mapearse al recibo exacto de email_dispatch_logs (provider + message_id + tenant + recipient); inbound replies solo se asocian si el email del remitente mapea inequívocamente a un dispatch histórico. Nunca confiar solo en prospect_id/email del payload. Ignorar targets ausentes/ambiguos/mismatch sin mutación. Transiciones monotónicas: eventos débiles tardíos no degradan delivered/opened/clicked ni respuestas humanas; bounce/complaint/suppression/unsubscribe prevalecen como safety states. No actualizar dispatch log si el evento fue duplicado, rechazado o no aplicado.
- Delayed, delivered, permanent bounce, transient bounce, failed, suppressed, complaint y negative reply son eventos distintos.
- Founder manual puede omitir solo automated daily quota; nunca reputation circuit breaker, suppression, cooldown, idempotency ni per-tenant limits.
- WhatsApp/mailto/SMS link abierto es HANDOFF_REQUESTED, no SENT/DELIVERED.
- No enviar ni replayar mensajes durante auditorías. No tocar recipients/suppressions reales para smoke.

## 8. Resiliencia, coste y rendimiento
- D1 queries tenant/realm scoped, bounded, paginated y con proyecciones explícitas; no SELECT * indiscriminado.
- Jobs durables, leases, retries bounded, Retry-After, dedupe, outbox, DLQ y estados de reconciliación.
- No repetir discovery/ICP expansion/geo ranking en requests de UI innecesariamente.
- Token bucket distribuido requiere estado persistente/atómico; no memoria del isolate ni KV eventual como garantía estricta.
- Sidecar/Scrapling es opcional; ausencia no bloquea core discovery/ingest/learning. No restaurar plaintext GITHUB_ACTIONS_TOKEN. No leer/imprimir secretos.
- Presupuesto incremental objetivo USD 0; no añadir card-gated APIs, R2, paid AI o provider premium como dependencia.
- Mantener cascade Gemini/Groq/Workers AI, provider order y model IDs. No introducir Grok/xAI.

## 9. Protocolo de ejecución para agentes
Cuando el propietario diga «continúa con el plan»:
1. Leer este archivo y el checkpoint del plan único.
2. Revalidar main SHA, branches, PRs, GitHub workflows/logs, Cloudflare build/deploy/logs y D1 schema/ledger de solo lectura.
3. Ejecutar la primera fase incompleta hasta cerrarla, sin pedir confirmaciones rutinarias. La falta de clientes no bloquea fases técnicas: usar tenants/fixtures sintéticos y sandbox; nunca usar prospects reales para smoke ni fabricar outcomes.
4. Hacer inspección dirigida una vez; implementar, testear, corregir y desplegar si el plan/hold lo permite. No quedarse en auditorías sucesivas.
5. OWNER_ACTION/BLOCKED_EXTERNAL no detiene trabajo independiente. No ejecutar acciones externas sensibles sin autorización.
6. Integrar en main; PR temporal solo si branch protection lo exige y debe fusionarse/cerrarse durante la misma fase. Cero PR propios abiertos al final.
7. Revisar logs completos; no confundir build con test suite ni deployment con Tenant end-to-end.
8. Al cerrar, eliminar la fase de la lista activa, registrar commit/tests/deploy/logs y actualizar el checkpoint y este AGENTS.md.
9. Respuesta final breve: fase, commits, pruebas, deployment, logs y bloqueo real. Sin explicación extensa.

## 10. Hold y despliegue
- La falta de créditos GitHub Actions hasta 2026-12-01T00:00:00Z bloquea solo esos workflows; no congela el trabajo Radar ni los despliegues Cloudflare.
- Cloudflare Workers Builds ejecuta `npm run verify:release`: audit, TypeScript lint, `test:radar` y build Vite/Worker antes de `npx wrangler deploy`. El pre-build de `wrangler.toml` se mantiene en `npm run build` para generar assets sin repetir el gate completo. No asumir que el gate corrió ni pasó sin leer el log exact-SHA. El sidecar Scrapling es manual/externo y sus pruebas opcionales se ejecutan con `npm run test:sidecar`; no bloquea el core Worker release.
- Después de cada push a main, comprobar el build exact-SHA, logs completos, Worker version, deployment ID y traffic. Si un build queda queued/failed, investigar y no declarar deploy.
- GitHub Actions queda como fallback opcional; ningún requisito de release debe depender exclusivamente de sus minutos.
- El Worker no despacha ni importa GitHub Actions. Scrapling queda como enriquecimiento manual/externo opcional; nunca condiciona Queue, cron, discovery, Tenant, BEM ni release. No añadir credenciales PAT al Worker ni restaurar dispatch automático. Una futura ejecución nativa requiere diseño/benchmark y SSRF/robots/rate-limit/aislamiento antes de activarse.
- No afirmar Tenant operativo por prospects D1. Requiere acknowledgement BEM, receipt/read-back, UI y outcome.
- No dejar PR abierto, branch temporal huérfana, migration sin read-back o error propio sin corregir.

## 11. Scope freeze
No añadir ideas nuevas al plan activo durante el programa salvo vulnerabilidad/incidente real, requisito legal/proveedor o bloqueo directo demostrado de cliente. Las mejoras nuevas aprobadas ya están distribuidas en las fases 1–9 del plan único.


## 12. Cierre finito y no-regresión
- El plan maestro de LocalFlowPro es la única fuente de fases activas. Este archivo no debe convertirse en roadmap paralelo.
- Ejecutar solo la primera fase incompleta. Al cerrarla, eliminarla de la lista activa del plan y dejar un registro histórico conciso; no conservar tareas resueltas como pendientes ni reabrir por mejoras opcionales.
- Las reglas permanentes descubiertas durante una fase se conservan aquí como invariantes, no como tareas repetidas.
- Reabrir una fase cerrada únicamente ante regresión demostrada, incidente real, obligación legal/proveedor o bloqueo directo de cliente con evidencia. Documentar el motivo y alcance exacto.
- Después de cada cambio significativo, actualizar el checkpoint del plan y este AGENTS cuando cambie una regla operativa; releer los archivos y comprobar SHA/main, PRs y Cloudflare Builds/deployments disparados por documentación.
- No declarar Tenant completo por build, D1 prospects ni HTTP 2xx: exige el ciclo autenticado hasta receipt/read-back, UI, acción elegible, outcome y aislamiento probado.
- Radar Tenant es capacidad primaria pagada; Founder es reemplazable. No permitir que trabajo Founder consuma el presupuesto o retrase los gates de Tenant.
- Mantener adquisición Founder sin outreach automático por defecto y sin exceder consentimiento, suppression, reputación ni jurisdicción. Los objetivos comerciales y límites de marketing están definidos en el plan maestro; no inventar canales ni presupuesto.


## 13. Regla vinculante: desarrollo continuo y cierre finito del programa
La sección de cierre del plan maestro en LocalFlowPro prevalece sobre cualquier hold o checkpoint histórico que pueda interpretarse como congelación general.

- La falta de créditos GitHub Actions afecta solo a workflows Actions. No bloquea commits, pruebas locales, Cloudflare Workers Builds, discovery, Queue/cron, ingest, BEM, Brain, Tenant ni el desarrollo del Worker.
- Scrapling/sidecar es enriquecimiento opcional. Si su ejecución depende de Actions o de una credencial no disponible, bloquear únicamente ese enriquecimiento; no el core Radar ni la entrega Tenant.
- Un P0 de seguridad bloquea solo el endpoint, acción o dato afectado. Mantener fail-closed donde corresponda y continuar los módulos independientes.
- OWNER_ACTION, BLOCKED_EXTERNAL, CI_LIMIT y BUILD_QUEUE requieren dependencia concreta, evidencia, criterio de salida y lista de tareas que continúan. No usar “hold general” ni fechas de espera arbitrarias.
- Tenant es la prioridad estratégica y capacidad pagada primaria; Founder es reemplazable y no debe desplazar el trabajo Tenant.
- Completar el trabajo técnico controlable antes del 03-12-2026; dejar solo acciones externas concretas y seguras. Bvelt debe estar preparado para el primer cliente pagador antes del 10-12-2026.
- Continuar por la primera tarea incompleta con dependencias satisfechas: inspección dirigida, implementación, pruebas, integración en main, lectura de logs exact-SHA y deployment cuando corresponda. No encadenar auditorías generales.
- Cerrar y retirar cada fase de la lista activa cuando cumple sus criterios; registrar SHA, pruebas, logs, deployment y residuales. No mantener fases eternamente abiertas por un proveedor o autorización externa.
- No afirmar Tenant E2E completo sin acknowledgement BEM, receipt/read-back, UI, action eligibility, outcome y aislamiento probado. Un residual externo puede permanecer deshabilitado sin bloquear el resto del producto.


## 14. Checkpoint de release 28-11-2026
- Commit e4f7f9dda2d5883f4c0cee169ba4e9f79cab5e51 corrigió el mock D1 del test de recibo Founder: first() pertenece al prepared statement base y no solo al resultado de bind().
- Cloudflare Workers Build 3356dfaa-2796-493d-91f2-df36108b37ad: SUCCESS; npm audit --audit-level=moderate sin vulnerabilidades, TypeScript lint, 97/97 tests, Vite build y Wrangler deploy completados para el release #338.
- Worker bvelt-radar versión #339 (cde2d201-bc37-4fc0-8ca7-85d4f2a89db9) y deployment 2cbdd76c-eb39-45d9-abff-8cfbedc9ce6e, con 100% del tráfico. El script etag de #339 es idéntico al de #338 (`4429bf829b0b586f39c342b9b4331a0374bf7c5c8f07f5a038723236ce242122`); #339 es una promoción/upload duplicado del mismo código ya validado, no un cambio funcional.
- No abrir PR para este cierre. La build manual duplicada del mismo SHA fue cancelada tras el despliegue confirmado.

## 15. Founder manual contact vs autonomous outreach — 28-11-2026
- Founder manual email is an explicit owner action. Jurisdiction classification (SEND_ALLOWED / OWNER_REVIEW / CONSENT_REQUIRED / POLICY_UNKNOWN) remains a signal for autonomous outreach and owner context; it must not by itself hide or block the manual email action. Manual dispatch still enforces valid recipient syntax, suppression/opt-out, Trust-Stack, global pause/circuit breaker, sender readiness, rate/budget governor where applicable, idempotency and provider acceptance.
- Autonomous Founder outreach remains separately gated by verified deliverability, resolveFounderEmailPolicy(...).status === SEND_ALLOWED, quality score and mission threshold. Do not weaken those automated gates as a side effect of changing manual UI behavior.
- WhatsApp phone normalization accepts local/national notation only when a country default is established. A US 10-digit number normalizes to +1; + and 00 international forms are preserved. A generated wa.me link means only that a syntactically usable recipient can be opened; never label the WhatsApp account verified unless verified separately.
- Manual WhatsApp remains a handoff to the user's app; recording a send/opt-in requires the corresponding explicit outcome. Keep SMS, telephone and WhatsApp distinct.
- 28-11 changes on main: src/worker.ts (bb6844b), src/phoneUtils.ts (617f24c), src/App.tsx (09d0f0b), src/test_radar.ts (a69493a). Build/deploy validation is pending; do not claim release until exact-SHA checks pass.

## 16. Founder dashboard contact recovery — 28-11-2026
- Manual email UI availability is independent of score/ICP/jurisdiction classification. A valid listed email can be selected by the Founder even when automation would rank/review/skip it. The explicit owner confirmation remains; hard suppression, unsubscribe/complaint/bounce, reply state, cooldown/touch cap, sender readiness, idempotency and provider acceptance remain server-side checks. Do not reintroduce `email_policy_owner_review` as a manual UI preflight block.
- Dashboard WhatsApp actions expose two separate user-triggered attempts for every syntactically usable phone: national digits without calling code and normalized international digits with calling code. Source account existence is unknown without WhatsApp verification API; neither option may be hidden or marked unavailable based on that unknown. Do not mark a WhatsApp account verified from a `wa.me` URL.
- Founder scoring now treats a published business email as a useful contact path even before mailbox verification; verification adds confidence, not the basic contact value. WhatsApp is not a score gate.
- AI copy prompt now requires a trade/evidence-specific opening hook, concrete enquiry-follow-up benefit and easy reply; deterministic fallback drafts updated for Founder and Tenant. Never fabricate operational problems or evidence.
- Main commits for this change set: 3cfd3c54c54cfa6afaed903996d390a7e01a7796 (email scoring), c5311b42de9cc994fc2f7baa4036871bebaa937c (worker scoring), a338554f9ce97541e3804936560cd357b38ed57d (WhatsApp source/prefix options), 17694f1d1c516ca3849aa323d14f3b605e5cb6c8 (national/international options), 9688a7e7a9213d58d502cbb4d3c6b22c93e054f1 (AI hooks), 3c753118c4192b9fe59e33ef3eaf525b3ebe08aa (fallback copy), a1866aed25c7223f8809e4b8590db0c330d2d87d + 8794f701a7022e457fdf94c40fe10df699f42503 (manual email UI), eb13442c8a24ffcc0cfe818677feb86d639b37b4 (regression test).
- Validation: Cloudflare exact-SHA build for eb13442c8a24ffcc0cfe818677feb86d639b37b4 is queued as a662b9a2-eb9b-4bbc-a752-8e6e8f9e8102; no passing build/deploy is claimed until it completes.

## 17. Founder manual email controls — superseded 2026-11-29
- Founder manual email may bypass soft score/ICP classification and the autonomous daily campaign quota only. It may not bypass jurisdiction/lawful-basis policy, recipient cooldown, the two-touch cap, suppression, opt-out, reply stop, idempotency, sender readiness or provider controls.
- The earlier manual override of jurisdiction, two-touch cap and cooldown is retired. Current source uses the same `resolveFounderEmailPolicy()` gate as autonomous dispatch and `getFounderOutreachEligibility()` for cadence.
- No manual or automated email was sent during QA. Do not reactivate outbound until the exact-SHA release gate succeeds and the Resend bounce/suppression reconciliation is closed.

## 18. Founder scoring version 2 — 28-11-2026
- Founder `contactabilityNew` is now included in the actual strategic `totalScore`; it was previously calculated but omitted, which depressed email-bearing prospects despite a high contactability breakdown.
- A valid published email adds the base contactability value before mailbox-provider validation; provider verification adds confidence. Phone and website remain additive, with contactability capped at 10 points in the Founder strategic formula.
- Existing Founder rows are lazily upgraded on dashboard reads exactly once using `signals_json.scoring_version`. The upgrade adds only the omitted contactability component, preserves existing evidence/signals, skips terminal disqualified/discarded/blocked/suppressed rows, and uses a conditional D1 update to avoid double application under concurrent reads. New research writes scoring_version=2.
- Regression tests cover actual total-score contribution and one-time historical score recovery. Exact-SHA validation remains pending.

## 19. WhatsApp dialling variant audit trail — 28-11-2026
- Keep the two Founder dashboard actions visible and independent: `WhatsApp · Sin código` and `WhatsApp · Con código`. The operator may try either or both; an unknown WhatsApp registration state must not hide either option or turn into an invitation/negative verification result.
- Every click now sends `phone_variant: "national" | "international"` to the existing tenant-scoped `/api/prospects/message-event` endpoint. The Worker validates that the variant is only attached to a WhatsApp `message_channel_opened` event and stores it in `prospect_events.content` JSON with channel/mode/tenant. No D1 migration is needed.
- Updated `src/App.tsx` and `src/worker.ts` in commits `1e3a63dee6bee2cd01d054cdb41aaf2bd91c46fd`, `ef9b096311867c2296a80a46965125d13f91b046`, and `cc47e9bedc92dd2e565f0ac0d2dc0f5bcb53c891`. This records an attempted handoff only; it does not claim the recipient has WhatsApp, that a message was sent, or that consent exists.
- Pending exact-SHA CI/deploy validation for these latest commits. Do not close the WhatsApp task until Radar quality checks and the production Worker deployment/read-back pass.

## WhatsApp dialling variants — production read-back — 2026-11-28
- Founder dashboard exposes separate `WhatsApp · Sin código` and `WhatsApp · Con código` handoff links. Both clicks record `phone_variant` (`national` or `international`) on the tenant-scoped prospect event; this is an attempted handoff only, never proof of account existence, consent, delivery or send.
- Worker `bvelt-radar` version #342 `ca6c1c43-15c9-4aee-85f6-a3ff99ce6e27` is deployed at 100% traffic via deployment `ddd95f78-f98b-4e14-80e6-a364eebc34da`. The version was uploaded immediately after the WhatsApp variant event code commit `cc47e9bedc92dd2e565f0ac0d2dc0f5bcb53c891`; deployment read-back confirms production version, not an exact-SHA test result.
- Exact-SHA test/build validation for the final WhatsApp variant event changes is still pending. Do not claim test coverage/deploy gate closed until a reproducible Radar build executes `verify:release` and read-back is recorded. Do not send real outreach as a smoke test.

## 14. Runtime documentation reconciliation — 2026-11-28
- GitHub Actions is not a product runtime dependency or release gate. Core Worker discovery, Tenant, queues, cron, BEM ingestion and deployment must function without Actions credentials.
- Scrapling is optional manual/external enrichment. Do not restore Worker-side GitHub Actions dispatch or PAT secrets. Keep any future sidecar runner separately scoped and explicitly approved.
- README deployment instructions must match this contract; no obsolete `GITHUB_ACTIONS_TOKEN_SECRET`, legacy plaintext token, or Actions dispatch setup instructions.
- WhatsApp national/international links are separate manual handoff variants. Record `phone_variant` only as an attempted handoff; never infer account existence, consent, SENT, DELIVERED or contacted from opening a link.
- Keep Founder/Tenant event scoping and suppression/idempotency guarantees unchanged.


## Release verification superseding the 2026-11-28 pending note — 2026-11-29
- Main commit `7ff44dd663dd4ca83c3c069ab8593052110e23d0` (WhatsApp normalizer regex escaping) passed Cloudflare Workers Build `7dfe2bbc-38d2-4692-b2f4-16f9a8d1ad47` with `npm run verify:release`.
- Production deployment `9cc9dedf-6e5b-4753-96bd-9f8f7118921e` is serving Worker version `b1c4faa8-9e70-46a4-bdf9-013539eb57b4` at 100% traffic (created 2026-11-29 11:43 UTC).
- This supersedes the 2026-11-28 statement that the release was pending. Keep device-level WhatsApp app smoke as a separate owner/device check; a valid wa.me URL is not proof of a WhatsApp account or message delivery.


## Founder first-customer readiness — production D1 read-only snapshot, 2026-11-29
- Founder `decision_state='actionable'`: 41 prospects; trade distribution: plumbing 23, HVAC 7, pest control 3, electrical 3, roofing 2, handyman 2, lawn care 1. 33 have `commercial_value_band='high'`, 4 premium, 4 medium. Average opportunity score ranges by trade from 57.3 to 75.5; these are model scores, not verified revenue.
- 31 Founder records carry `outcome='whatsapp_manual_ready'`; 5 are `manual_review_ready`. A wa.me handoff is not WhatsApp-account verification or proof of message delivery. Keep owner-initiated manual contact and explicit outcome logging.
- Sender governor currently has `daily_limit=2`, `sends_today=2`, and reason `14-day bounce rate 11.1%; daily cap 2.` Do not raise this limit or run bulk email. Improve list hygiene and verify exact provider events first; manual WhatsApp remains a separate owner action.
- Read-only `email_dispatch_logs` snapshot: 68 delivered, 36 bounced, 4 delayed, 69 dispatched. Do not derive a deliverability rate by dividing these all-time aggregates; use the governor's defined rolling window and provider event reconciliation.
- Queue history includes 1,158 legacy `completed_zero_prospects` discovery jobs and 4 `completed_source_degraded` jobs. Treat zero-result legacy jobs cautiously; the newer source-degraded state is the authoritative distinction going forward.
- Founder daily mission target is 3 outreach while the global email governor is capped at 2/day. Mission outreach counts may include manual channels; never interpret them as authorization to send 3 emails.
- Tenant D1 rows currently include legacy/test tenant configs at `contract_version=0` and `verification_state='UNKNOWN'`; do not treat them as a paying customer or as a verified canonical Bvelt tenant. Tenant outreach remains blocked until a real Bvelt profile syncs and passes the contract/verification gate.

- Queue read-only snapshot (2026-11-29): 4,208 `queue_jobs` completed, 4 completed_source_degraded, 1,158 legacy completed_zero_prospects, 1 failed; no queued/running queue_jobs rows. Sidecar history: 20 completed, 9 failed, latest failure 2026-11-18; no pending sidecar dispatches. Do not confuse historical sidecar failures with current queue backlog.


## Deliverability audit — Resend account metrics, 2026-11-29
- Resend domain `bvelt.app` is verified, sending enabled; SPF and DKIM records are verified.
- Resend account metrics for 2026-11-15 through 2026-11-29: 58 sent, 39 delivered, 19 bounced (16 permanent, 3 transient), 20 delayed; account-level bounce rate 32.76%. The most recent four reviewed sends on 2026-11-29 were delivered; older batches on 2026-11-19 and 2026-11-22 include permanent bounces.
- Radar governor snapshot separately reports a 14-day bounce rate of 11.1% and daily email cap 2. These metrics are not reconciled and must not be treated as interchangeable. Keep the 2/day cap; do not raise it or bulk-send until provider events, governor window and recipient hygiene are reconciled.
- Continue owner-approved manual WhatsApp handoffs as a separate channel; never interpret wa.me links as account verification or delivery confirmation.


## QA post-plan checkpoint
- Runtime evidence log: `docs/QA_RUNTIME_AUDIT_2026-11-29.md`. Re-read the latest sections before repeating runtime tests or making changes.
- Founder/Tenant remain strictly separate. `contract_version=0` / `verification_state=UNKNOWN` rows are legacy/test state, not verified customers.
- Founder outreach stays manual and capped at 2 emails/day. No bulk sends, automatic outreach, or production test messages.
- HTTP 409 from `/decision` can be an intentional guard (owner confirmation, preflight, idempotency); classify reason codes before treating as defect.
- Two `/prospects` 503 `exceededCpu` events on 2026-11-24 are historical. Recheck CPU and query plan after any code changes; do not migrate scores inside a latency-sensitive GET without bounded work.
- Do not mark Tenant E2E complete until a QA profile is authenticated, the bootstrap contract is acknowledged, search runs in isolated QA, BEM ingest acknowledges the exact count, and read-back proves tenant scope.


## 15. QA runtime corrections — 2026-11-29 16:40 UTC
- Latest Cloudflare metadata: Radar Worker deployment `ba2f0bd8-49d2-48b4-912c-96447f4d5de9`, version `d7ea6cd9-0f7f-4779-926f-b6c38b5b156c`, 100% traffic, created 15:06:59 UTC. This supersedes the older 11:43 UTC deployment/version note above. Deployment metadata does not prove exact Git SHA provenance.
- QA runtime evidence is in `docs/QA_RUNTIME_AUDIT_2026-11-29.md`; it is read-only and must be reviewed before further runtime tests.

### Founder workbench counts — use canonical queue metrics
- Current read-only Worker-equivalent aggregation: 949 Founder records, `pending_email=0`, `whatsapp_drafts=31`, `contacted=74`, `replied=1`.
- 31 `whatsapp_manual_ready` rows are draft/manual handoff only, not sent/delivered. 5 `manual_review_ready` rows require human review.
- The 41 rows with `decision_state='actionable'` are not 41 fresh prospects: 12 sent, 10 delivered, 9 hold, 5 queued, 3 bounced, 1 discarded and 1 notified. Use workbench status/cooldown/suppression filters, not decision_state alone, to report fresh outreach availability.
- No production outreach was sent during this audit.

### Sender-governor evidence correction
- Resend 14-day account metrics: 58 sent, 39 delivered, 19 bounced, 20 delayed, 0 complaints; 32.76% bounce rate. Last 7 days: 14 sent, 14 delivered, 0 bounced/delayed. Preserve bounce suppressions and keep the conservative cap.
- Radar D1 14-day email dispatch ledger: 52 unique provider messages (33 delivered, 16 bounced, 3 delayed); it differs from Resend account metrics by 6 messages and event-state distribution. Reconcile provider IDs/events before treating D1 as account-wide.
- `checkSenderGovernor()` currently includes `delayed` in its rolling bounce numerator although the state machine treats `delivery_delayed` as transient. Track delayed separately; do not label it a hard bounce.
- Stored `sender_governor_state.last_reset_day` was 2026-11-19 and its `sends_today` value is stale. Do not present the persisted row as a current account-wide daily count.

### P1 policy mismatch — Founder manual email cooldown
- `getFounderManualEmailEligibility()` and `src/test_radar.ts` explicitly allow manual Founder sends to bypass soft two-touch and `cooldown_until` limits. This conflicts with the canonical policy in this file: Founder manual may bypass only automated daily quota, never recipient cooldown, idempotency, suppression or reputation controls.
- Do not use repeated manual Founder email sends as a workaround. Restore the cooldown/touch-cap guard during the post-diagnostic fix round; keep owner confirmation and automated daily quota as separate controls.
- The current Resend 14-day rate is still elevated despite a clean 7-day sample. No bulk email, no automatic outreach, and no cap increase.


## 16. Resend webhook verification — current source guard is wired
- Correction to the earlier provisional P0: active `src/worker.ts` calls `verifySvixWebhookSignature(await request.clone().text(), request.headers, env.RESEND_WEBHOOK_SIGNING_SECRET)` before accepting `POST /webhook/resend` when the dedicated secret binding is present.
- The global authorization gate also requires service/session authorization or the configured webhook token for generic event aliases. These are not anonymous public writes.
- Keep route-level tests for missing/invalid/tampered/stale signatures as a required QA gap; the helper test alone does not prove the route wiring. Verify the secret is non-empty without reading or printing it.
- Latest active Radar Worker metadata must be rechecked; version metadata does not prove exact Git SHA.

## 17. Generic event aliases — P2 hardening, not anonymous access
- `/api/events`, `/events`, `/api/reply`, `/webhook/events` and `/webhook/brevo` pass through the global service/session authorization or shared webhook-token gate.
- The legacy non-Resend `handleProspectEvent` branch can resolve by ID/email without tenant scoping. Keep these aliases restricted to trusted Founder/service scope; deprecate unused aliases or add provider-specific signature and tenant-scoped receipt validation.
- Do not describe them as unauthenticated public writes while the global gate remains in place.

## 18. P2 security hygiene — public /health must not expose tenant diagnostics
- `/health?tenant_id=...` currently returns tenant prospect counts and internal queue/provider/Telegram/circuit-breaker diagnostics without Firebase auth. Keep public liveness minimal; require service/tenant auth for detailed diagnostics.


## 19. Radar deployment and webhook gate recheck — 2026-11-29 16:50 UTC
- Active deployment: `53df4a22-da77-4a45-ac5b-b39e6f953117`, version `442a6156-0968-4f0d-a51b-7e0e14ed542b`, 100% traffic, created 16:44:26 UTC. This supersedes the older `d7ea6cd9` note.
- The active source contains the Svix verification guard. Version metadata source is Wrangler and does not expose an exact Git SHA; retain exact-SHA validation as a separate release gate.

## 20. Latest deployment metadata — 2026-11-29 16:50 UTC
- Active Radar deployment `0aa86a4e-4ba9-4a8f-8027-43c110326caa`, version `c16b168b-34e7-4985-b787-48a47115d729`, 100% traffic, created 16:50:16 UTC. Supersedes the 16:44 `442a6156` note. Wrangler metadata still does not prove exact Git SHA.


## 21. Immediate outbound safety gate — 2026-11-29 recheck
- **Do not dispatch Founder email** until server-side enforcement blocks CONSENT_REQUIRED, OWNER_REVIEW, and POLICY_UNKNOWN. The policy helper currently classifies these states but getManualSendPreflightError() does not enforce them; read-only D1 shows 6 CONSENT_REQUIRED and 9 POLICY_UNKNOWN prospects currently marked delivered.
- Founder manual approval may bypass automated campaign quota only. It must never bypass recipient cooldown, touch cap, hard suppression, reply stop, idempotency, jurisdiction policy, or reputation controls.
- Do not send WhatsApp to any whatsapp_manual_ready prospect without a verified account and explicit recipient opt-in with a verifiable evidence reference. Current aggregate: 31 drafts, 1 account verification, 0 explicit opt-ins.
- Preserve all existing suppressions and historical events. No retry, bulk dispatch, WhatsApp handoff, or outbound message while the legal/consent gate is open.
- Sender governor continues at its conservative cap; delivery_delayed must not be counted as a hard bounce after the taxonomy fix. Do not invoke state-mutating governor reset as an audit shortcut.
- Evidence: docs/QA_RUNTIME_AUDIT_2026-11-29.md sections 20–22 and https://github.com/rayleblanc/LocalFlowPro/blob/main/docs/QA_EVIDENCE_LOG_2026-11-29.md.

### Scope correction — jurisdiction gate
- The autonomous outreach predicate does require emailTrustPolicy.status === SEND_ALLOWED. The bypass is specifically manual Founder dispatch: getManualSendPreflightError() does not enforce resolveFounderEmailPolicy().
- Do not use manual Founder email for CONSENT_REQUIRED, OWNER_REVIEW or POLICY_UNKNOWN until the manual route applies the same fail-closed gate. Do not describe the autonomous path as missing this check.

## 22. Manual jurisdiction policy clarification — 2026-11-29
- Correction to section 21: current product policy in sections 15–16 intentionally permits an explicit Founder manual email action to proceed even when autonomous jurisdiction classification is OWNER_REVIEW, CONSENT_REQUIRED or POLICY_UNKNOWN. Do not treat those labels alone as an automatic block on the manual UI.
- The manual confirmation currently asks the owner to attest to a valid basis and no opt-out, but it does not persist the basis type, source, evidence reference or jurisdiction-specific rationale. This is an auditability gap before scaling outbound, not proof that the historic messages were unlawful.
- Preserve the autonomous SEND_ALLOWED gate. Improve manual owner confirmation into a structured, timestamped basis declaration; if the owner cannot provide a basis, keep the contact in review. Update AGENTS and tests together if the policy is changed.

## 23. Autonomous outreach runtime flag — superseded 2026-11-29
- Production currently has `FOUNDER_AUTO_OUTREACH=false`; this binding was read as plain text and remains unchanged.
- Current source uses `isFounderAutoOutreachEnabled()`: only explicit `true`, `1` or `yes` enables automation. Missing, empty or false values now fail closed.
- Regression tests cover missing, empty, false and explicit opt-in values. Exact-SHA build/deploy is pending; do not claim the new default is live until deployment is verified.
- No emails were sent during QA.


## 24. Superseding correction — Founder manual recipient cadence (2026-11-29)
- The earlier section 17 statement that manual Founder email bypasses the two-touch cap and soft cadence cooldown is superseded by code change 5869118b1f5fd3cf9964bd8982e1b0923efa38fa.
- Current source now routes getFounderManualEmailEligibility() through getFounderOutreachEligibility(); both enforce hard recipient state, reply stop, pending/ambiguous dispatch, two-touch cap, stored cooldown_until, minimum five-day interval and 45-day follow-up window.
- src/App.tsx also computes contact-history/touch counts for the workbench and hides manual email readiness when cooldown or cadence is exhausted.
- Manual owner review may bypass soft score/ICP and the autonomous daily campaign quota only. The separate jurisdiction enforcement is now implemented in current main; see section 25.
- Regression tests now explicitly cover new prospect allowed, eligible follow-up, stored cooldown blocked, two-touch cap blocked, recent contact blocked, pending dispatch blocked and reply blocked.
- Exact-SHA Cloudflare build 0e41418b-6754-42ca-8295-f64deb4c7b98 was observed QUEUED for this commit at 17:19:23 UTC. It has not yet been proven green or deployed. Production still served the previous deployment at the last read-back; do not claim the fix is live until build and deployment evidence confirm it.


## 25. Founder manual jurisdiction enforcement — 2026-11-29
- `getManualSendPreflightError()` now requires `resolveFounderEmailPolicy(prospect).status === "SEND_ALLOWED"`. It returns explicit block reasons for `CONSENT_REQUIRED`, `OWNER_REVIEW` and `POLICY_UNKNOWN`; the generic owner confirmation no longer overrides those statuses.
- `resolveProspectContactability()` also sets `manual_email_available=false` for any status other than `SEND_ALLOWED`, so the UI and API agree.
- Regression coverage: US allowed; Canada blocked without basis/source/role evidence; documented Canada allowed; UK corporate allowed; UK unknown subscriber and unknown jurisdiction blocked.
- This intentionally supersedes the earlier manual-jurisdiction exception described in section 18 and the policy-intent correction in the runtime audit. Owner approval cannot substitute for lawful basis or consent.
- Exact main SHA `a57151cf711bee9f733a2988efcd11150c30898f` has a Cloudflare Build queued. Latest observed production deployment is Worker version #360 (`9e5a0b1f-617b-405d-a13f-dcb1c852ec3d`, 17:41 UTC); metadata exposes no Git SHA, so it cannot be attributed to this change. Do not claim the new guards are deployed until the exact-SHA build and deployment are confirmed.


## 26. Latest QA release checkpoint — 2026-11-29 18:10 UTC
- This checkpoint supersedes the stale exact-SHA build reference in section 25; the jurisdiction policy and its tests remain unchanged.
- Current main SHA: `57d025644ee3515d3d002c0fee79fcba44bb2912`.
- Cloudflare Workers Build: `26d3bf67-80b2-41d3-a977-22e997b960ad`, exact current SHA, QUEUED at last read. Command: `npm run verify:release`. No test/build logs beyond initialization were available.
- Active production deployment remains version `9e5a0b1f-617b-405d-a13f-dcb1c852ec3d` at 100%; no exact-SHA deployment proof. Do not send Founder email while the new manual jurisdiction gate is not proven live.
- Generated email subject fix is in main: `normalizeGeneratedMessage` strips repeated Re:/Fwd: prefixes, the queue applies normalization before dispatch, and regression tests exercise the real function. Release gate pending.
- No outbound messages, D1 writes, suppression changes, secrets or production dispatches were performed during this QA pass.


## 27. Sender Governor and test-runner correction — 2026-11-29
- Current main fixes the 14-day hard-bounce numerator to count only `bounced`; `delayed` remains a transient send attempt and must not inflate the hard-bounce rate.
- The Radar test harness now calls `runTests()` only after all test registrations. Do not place test definitions after the runner invocation.
- Regression coverage verifies a high delayed count with zero hard bounces does not throttle the Sender Governor.
- Commits: `aa090962dbc8e58aaefea1f5c73aeead5385d119`, `1ba5a871c2f4dbcbcc5ff8332b642cea15ef4746`.
- Exact-SHA build `aaf30bf3-b518-4205-8dc6-92b1b4f62964` is queued; production still runs `9e5a0b1f-617b-405d-a13f-dcb1c852ec3d`. Do not consider the fixes live until build/test/deploy read-back succeeds.


## 28. Exact-SHA release gate follow-up — 2026-11-29 18:55 UTC
- Build `6c298117-b202-4c0f-9dd9-8698c1a01e63` (SHA `88297556026dab8a714871ebeee90870c4dcc2b0`) failed test 17 because the `emailOnly` fixture omitted `country_code`. The resolver correctly failed closed with unknown jurisdiction. Test fixture now explicitly declares US; no policy/runtime behavior changed.
- Fix commit: `50db7091bede05952c5e3e306ec439d3796405bd`. Exact-SHA build `2a23f31b-4896-415f-b8e4-982af7d9cc62` is QUEUED. Await its logs and final outcome before any release claim.
- Keep all jurisdiction, consent, suppression, cadence and owner authorization gates intact. No outreach, D1 writes, secrets, or production deployment performed during this correction.


## 29. Bvelt exact-SHA deployment read-back — 2026-11-29 18:57 UTC
- LocalFlowPro release gate for SHA `f70b8893f281b8f26c0038b53569dd6f408de57e` completed successfully: 427 tests passed, 0 failed; Vite build and Wrangler deploy command succeeded.
- Cloudflare read-back confirms Bvelt version #352 `81164dbb-97a9-4499-8743-d4ba314f465e` is assigned 100% traffic. This does not verify public browser behavior or authenticated billing.
- Radar release gate for SHA `50db7091bede05952c5e3e306ec439d3796405bd` is still queued as build `2a23f31b-4896-415f-b8e4-982af7d9cc62`. Keep production Radar unchanged until its own exact-SHA gate succeeds.

## 30. Runtime observability and exact-SHA build follow-up — 2026-11-29 19:00 UTC
- Current build `2a23f31b-4896-415f-b8e4-982af7d9cc62` for SHA `50db7091bede05952c5e3e306ec439d3796405bd` is RUNNING but has emitted no log beyond dependency cache restore / Python 3.12.16 installation. Continue polling this build ID; do not duplicate/retry until terminal outcome or confirmed cancellation.
- Last 24h runtime warnings on deployed versions: Abstract API 401; BizData timeouts; Geoapify timeout/unsupported categories; Overpass zero discovery. Existing zero-cache behavior explicitly skips `markSearched` on infrastructure/ambiguous empty results, preventing false exhaustion. No error-level Radar events returned.
- No deployment of this candidate, D1 mutation, outbound email, or prospect outreach until exact-SHA gate passes.


## 31. Exact-SHA release gate passed — 2026-11-29 19:01 UTC
- Commit `50db7091bede05952c5e3e306ec439d3796405bd` passed build `2a23f31b-4896-415f-b8e4-982af7d9cc62`: custom Radar suite all passed; Node test runner 59/59, 0 failed; TypeScript and Vite production build passed (1,660 modules).
- Wrangler deploy completed. Cloudflare confirms version #361 `074e298d-7f88-48ee-84a4-a18be3d1030e`, deployment `b1fe6c4c-f3d9-4465-af06-b76c250ee352`, 100% traffic.
- `FOUNDER_AUTO_OUTREACH=false` and `GEMINI_PAID_TIER_CONFIRMED=false` were verified in the deployed version bindings. Do not enable without separate owner approval.
- Runtime warnings to investigate later: Abstract API 401, BizData/Geoapify timeouts, unsupported provider categories. Existing infrastructure zero-cache guard correctly avoids marking markets exhausted after infrastructure failures.
- No D1 data writes, outbound email, outreach, billing, or secret changes were performed in this QA cycle.


## 32. Superseding manual Founder email safety recheck — 2026-11-29 19:05 UTC
- The older sections claiming manual Founder email bypasses recipient cooldown/touch caps or jurisdiction gates are stale and must not be followed. Current `src/worker.ts` `getManualSendPreflightError()` calls `resolveFounderEmailPolicy()` and blocks every state except `SEND_ALLOWED`; current `getFounderManualEmailEligibility()` delegates to `getFounderOutreachEligibility()`, which checks pending idempotency, terminal/replied states, two-touch cap, `cooldown_until`, minimum 5-day interval and 45-day follow-up expiry.
- `src/test_radar.ts` has explicit regression assertions for Canada `CONSENT_REQUIRED`, unknown `POLICY_UNKNOWN`, UK `OWNER_REVIEW`, documented Canada/UK corporate exceptions, cooldown active, two-touch cap, recent-send cooldown, pending dispatch and replied contacts. These tests passed in the deployed exact-SHA build (custom suite all passed; Node 59/59).
- No manual Founder email should be sent unless policy is `SEND_ALLOWED` and all additional preflight, suppression, sender, Trust-Stack, idempotency and owner-confirmation gates pass. The deployed binding still has `FOUNDER_AUTO_OUTREACH=false`.
- One stale inline comment remains near `getFounderManualEmailEligibility()` saying manual can bypass jurisdiction review; this contradicts the actual earlier preflight. Correct that comment in a future code-only cleanup, without changing behavior or tests.


## 33. Live runtime checkpoint — 2026-11-29 19:20 UTC
- Active Radar deployment remains version #361 `074e298d-7f88-48ee-84a4-a18be3d1030e`, deployment `b1fe6c4c-f3d9-4465-af06-b76c250ee352`, 100% traffic. Cloudflare Observability over the last 24 hours filtered to this exact version returned 0 warning/error events and 0 HTTP 5xx events.
- The earlier-version warning sample contains Abstract API 401, BizData timeouts and zero-discovery/provider-degraded events. The zero-cache guard logged that it skipped `markSearched`; do not mark these markets exhausted or treat provider degradation as a true zero-market result.
- Exact-SHA release for `50db7091bede05952c5e3e306ec439d3796405bd` passed: custom suite all passed, Node 59/59, TypeScript/Vite passed; Worker #361 is active. Version metadata itself does not expose Git SHA.
- Founder manual email remains fail-closed unless policy is `SEND_ALLOWED`; cooldown, two-touch cap, pending idempotency, suppression, reply stop and jurisdiction gates remain mandatory. `FOUNDER_AUTO_OUTREACH=false`; no outreach or email was performed.
- Tenant E2E remains BLOCKED_EXTERNAL until an isolated authenticated QA profile exists. No D1 writes, queue enqueues, email, Telegram, WhatsApp, or prospect dispatch were performed.

## 34. Live Tenant and Resend checkpoint — 2026-11-29 20:00 UTC
- Read-only RADAR_DB: 2 tenant_config rows, both legacy contract_version=0 / verification_state=UNKNOWN / realm TENANT, no profile/location/source provenance; tenant_refresh_log 0 rows; radar_bem_sync_state Founder-only. Tenant lifecycle is not verified and no row should be promoted as a real paying tenant.
- Last 7-day queue statuses: 1,175 completed, 5 completed_source_degraded, 11 completed_zero_prospects. Keep degraded-source outcomes distinct from true zero prospects.
- Resend account 15–29 Nov: 58 sent, 39 delivered, 19 bounced (16 permanent, 3 transient), 20 delayed, 0 complaints/failures; historical bounce rate 32.76%. Exact recent 7-day window: 14 sent / 14 delivered / 0 bounced or delayed; D1 email_dispatch_logs matches 14 distinct message IDs all delivered. Four messages on Nov 29 also delivered.
- Resend webhook endpoint remains enabled; 85 recent events returned success. No email, replay or retry was sent during QA.
- Active version #361 bindings: FOUNDER_AUTO_OUTREACH=false, GEMINI_PAID_TIER_CONFIRMED=false, GITHUB_ACTIONS_TOKEN empty. Keep automation and paid AI disabled absent separate approval.


## 35. Tenant opportunity evidence integrity — 2026-12-23
- Never derive missing `fit_score`, `intent_score`, `pain_score`, `ability_to_pay_score`, `contactability_score`, `timing_score`, `evidence_score` or `signal_freshness_score` from `strategic_score` or from another metric. Persist absent values as SQL NULL and render UNKNOWN/ND; preserve an explicitly computed numeric 0.
- Never substitute `expected_value` with strategic score, final score, ticket benchmarks or a synthetic multiplier. A positive `expected_value` is a modeled estimate only when the scoring logic has qualifying observed pain evidence; it is not realized revenue. Missing/zero/unsubstantiated expected value is NULL/ND. Actual revenue belongs only in explicit outcome fields/events.
- A persisted strategic score may be projected into an opportunity only when it exists and is finite. No fallback score 50. Priority tier may be derived from that persisted strategic score; buyer metrics may not.
- Opportunity projection is centralized in `src/opportunityProjection.ts`; regression suite `tests/opportunityProjection.test.ts` verifies absent metrics stay NULL, explicit zeros stay zero, expected_value zero becomes NULL and missing strategic score refuses projection.
- `upsertOpportunity` must preserve NULLs, reject tenant scope mismatches, and only update a conflicting opportunity when both prospect_id and canonical tenant match. Fallback persistence must never use destructive INSERT OR REPLACE.
- Global scheduled discovery/maintenance is Founder-only. Tenant prospecting is demand-driven from an authenticated, versioned tenant profile; Founder cron must not create, re-score or refresh Tenant opportunities.
- The strategic score is a deterministic prioritization heuristic, not a calibrated purchase probability. `ability_to_pay_score` is a proxy derived from observed business/scale signals, not verified financial capacity. Preserve the distinction in UI and reporting until outcome calibration exists.
- Latest implementation checkpoint: code SHA `e395d0347a86b30a427dd73e990c271242ffd866`; package-lock security patch SHA `9c1306e800bfd4ad7836ca72fcb76575fb7f2f28`. Cloudflare exact-SHA release build `8632a761-57d3-4620-94e4-e8532f65c31e` was running when this checkpoint was written; do not call it green or deployed until full logs and production read-back confirm.


## 36. RTA-001 exact-SHA release closure — 2026-12-23
- Supersedes the running-build checkpoint in section 35. Cloudflare build `8632a761-57d3-4620-94e4-e8532f65c31e` for code/lock SHA `9c1306e800bfd4ad7836ca72fcb76575fb7f2f28` completed SUCCESS.
- Release gate command `npm run verify:release`: npm audit PASS (0 vulnerabilities after postcss-selector-parser 6.1.6), lint/TypeScript PASS, custom Radar suite **106/106 PASS**, Node test suite **63/63 PASS** including all 4 `projectProspectOpportunity` regressions, production build PASS.
- Cloudflare deployment read-back: deployment `4686098f-b520-4502-9b63-4817e3c534fc`; Worker version `819a4920-ac94-4b36-aa4c-14278cf51640` at **100% traffic**. No D1 migration or D1 data mutation was part of this release.
- Stale pre-fix builds were cancelled; the earlier build `ff15babd...` failed at npm audit on 6.1.5 before code tests. It is not the result for the released SHA.
- Still NOT_TESTED: authenticated Tenant journey, BEM receipt/read-back, live provider discovery precision/recall, and tenant A→logout→tenant B browser isolation. Release gate passing does not certify E2E or outcome calibration.


## 37. Tenant buyer semantics — 2026-12-23
- Tenant score `senal` is a market/entity signal (e.g. recent permits or a name hint for property/facility/HOA/GC), not buyer purchase intent. Store it in `score_breakdown.market_signal` and `why_now_json.market_signal_*`; keep `intent_score = NULL` until an explicit intent event is observed.
- Tenant buyer fit is a potential relationship, not a verified buyer. Copy and state must say “potential buyer candidate”; never “recurring B2B client” from name keywords alone.
- Tenant mode does not observe buyer pain, financial capacity or general freshness. Persist `pain_score`, `ability_to_pay_score`, `signal_freshness_score`, and unobserved `timing_score` as NULL, not 0. A verified active permit signal within 90 days may set timing_score=100; it does not set intent_score.
- `evidence_score` is a bounded evidence-coverage heuristic from observed Tenant signals and a real website; it is not a calibrated probability. `confidence_score` remains heuristic and must not be described as probability.
- Tenant `commercial_value_band` remains `unknown` and `expected_value` NULL until evidence and economic inputs support a model. Strategic priority score is not commercial value or revenue.
- Tenant candidate `decision_state` remains `identified` pending human validation; high priority tier is a review order, not authorization to contact or proof of buyer intent.
- Code checkpoint: `aa9d30b7ed03439e68391d65f04c0c0114aa4ec2`; exact-SHA Cloudflare release build `9e39f4e3-5eac-4eae-a175-4a84b8a71487` was queued at this checkpoint. Do not claim release/deploy until it passes all gates and active version read-back.


## 38. Tenant route authorization and BEM evidence semantics — 2026-12-23
- The global Worker gate already protects Founder-only routes; the defect was that opportunities/missions/settings routes were omitted from `isTenantScopedRequest`, so authenticated Tenant service calls were blocked before their route-level tenant checks. Added `isTenantOpportunityRoute` to the allowlist and `resolveTenantScope` to each list/detail/backfill/mission/settings/ROI handler. Tenant scope defaults to the authenticated tenant and rejects mismatched query/body tenant IDs; Founder authority remains explicit.
- Removed opportunistic `UPDATE opportunities SET tenant_id=...` ownership normalization from GET. Reads now join prospects with tenant equality and filter both opportunity and prospect realms. Auto-heal remains idempotent but scoped to the authenticated tenant.
- Tenant API responses quarantine legacy unversioned metrics: all buyer dimensions/economics become UNKNOWN/NULL unless `why_now_json.tenant_metrics_version=1`; terminal outcome states remain intact. New Tenant score jobs stamp version 1. Auto-heal of legacy Tenant prospects emits version 0 and never copies positive expected_value.
- Tenant ROI now returns `pipeline_ev_usd: null` and `pipeline_ev_status: NOT_ASSESSED`; Founder modeled pipeline remains explicitly `MODELED_ESTIMATE`. Average score is labelled `strategic_priority_heuristic`.
- Tenant market signals are not purchase intent. Intent, pain, ability-to-pay, freshness and unobserved timing remain NULL; only a qualifying recent permit signal can populate timing. Commercial value remains unknown; decision state remains identified pending review.
- Tenant evidence facts and inferences are now separated. `opportunity_signals` no longer receives hardcoded confidence 0.85; Tenant confidence/freshness fields are NULL until sourced per fact. The BEM sender labels score as `tenant_market_priority_heuristic`.
- Code HEAD `90f29b9f1fc3fc83db0f6f4ec5b9cc58ff6d377a`; Cloudflare exact-SHA release build `08ae2b37-e69c-441c-8d08-58dba5adf178` was queued at this checkpoint. Do not claim release/deploy until verify:release and active-version read-back pass.


## 39. Runtime integration binding inventory (names only) — 2026-12-23
- Cloudflare Worker settings confirm bindings exist for `RESEND_WEBHOOK_SIGNING_SECRET`, `BVELT_TENANT_INGEST_URL`, `BVELT_TENANT_INGEST_KEY`, `RADAR_SERVICE_KEY`, `FOUNDER_SERVICE_KEY`, `RADAR_DB`, `RADAR_QUEUE`, `GEOAPIFY_API_KEY`, `GROQ_API_KEY`, and `GEMINI_FOUNDER_API_KEY`. Secret values were not read or exposed.
- Resend webhook signature path therefore has its required secret binding present (valid signature acceptance still not exercised end-to-end). BEM ingest credentials and URL are configured; current D1 snapshot contains a non-canonical test realm `tenant_custom_01`, while sender intentionally forwards only canonical `bvelt_*` tenant IDs. No real Tenant→BEM sync is certified yet.
- No new account, key, card, paid service or Worker binding was created.


## 40. Runtime reconciliation — Founder BEM ingest vs Tenant ingest — 2026-12-25

**Read-only Cloudflare settings snapshot (names/types only):**
- Radar Worker has `BVELT_INGEST_URL`, `BVELT_TENANT_INGEST_URL`, `BVELT_TENANT_INGEST_KEY`, `RADAR_SERVICE_KEY`, `FOUNDER_SERVICE_KEY`, `RADAR_DB`, `RADAR_QUEUE`; it does **not** currently expose a `BVELT_INGEST_KEY` binding.
- Bvelt Worker has `RADAR_SERVICE_KEY`, `RADAR_TENANT_INGEST_KEY`, `RADAR_TENANT_WORKER_URL`, `ENABLE_RADAR_TENANT=1`.
- Radar `pushMarketObservationsToBem()` uses `BVELT_INGEST_KEY || RADAR_SERVICE_KEY`; Bvelt `handleRadarObservations()` accepts only `RADAR_SERVICE_KEY`. Therefore Founder global observation ingest is configured by the shared `RADAR_SERVICE_KEY` fallback, not by a separate `BVELT_INGEST_KEY` in the current Worker settings.
- Tenant observation delivery remains separate: Radar `BVELT_TENANT_INGEST_KEY` → Bvelt `RADAR_TENANT_INGEST_KEY`, with `X-Bvelt-Tenant-Id` and canonical `bvelt_...` scope. Do not substitute `FOUNDER_SERVICE_KEY`.
- Binding names/presence were checked only. Secret values were not read, so equality of the two sides' shared keys is **not** verified. No production ingest was sent to test credentials.
- **Security follow-up:** the shared `RADAR_SERVICE_KEY` currently serves Bvelt→Radar Tenant service calls and Radar→Bvelt Founder ingest. Evaluate a dedicated Founder-ingest credential and receiver contract in a separately reviewed, dual-key migration; do not rotate, split, or remove secrets ad hoc.
- Radar current deployment read-back: deployment `11488df4-f75b-4483-8041-018e8537b990`, version `439e7539-5eb1-4e9b-912a-7ea4421253e1`, 100% traffic (2026-12-23). This proves active deployment metadata, not a live end-to-end ingest receipt.
- Founder auto-outreach remains `false`. Gemini paid-tier confirmation remains `false`. No outreach or paid provider use was initiated.



## 41. External UI reference archive — 2026-12-26
- `21ar/open-ui` is approved as a **reference-only** interaction/design archive, not as a dependency or source of copied assets. Read its `AI.md`, app/interaction `DESIGN.md` and actual recording before adapting a pattern. No root LICENSE file surfaced; rights to reuse recordings/screenshots/snippets remain unconfirmed.
- Founder and Tenant may independently adopt common usability principles (clear loading/empty/error/success, accessible cards/sheets, keyboard alternatives, reduced motion) but must keep separate identities, prospects, state, scoring, permissions, actions and data. This source does not change Radar scope or the canonical Bvelt plan.
- Detailed references and Bvelt UI priorities are documented in LocalFlowPro master plan §0.28 and QA §8.79. No code or assets copied; implementation NOT_STARTED.


## 42. First-customer release gates — 2026-12-26
- Operational checklist: `docs/PLAN_FOUNDER_TENANT_FIRST_CUSTOMER_2026-12-26.md`. LocalFlowPro canonical checklist: `docs/RELEASE_GATES_FIRST_PAID_CUSTOMER_2026-12-26.md`.
- Radar Worker `439e7539` active at 100%; current main `b0065c5` has docs-only changes after runtime deployment. No open PRs. Radar CI is PR/workflow_dispatch only; do not claim current-main CI passed without dispatch evidence.
- Founder auto-outreach and paid Gemini remain disabled. Founder and Tenant identities, prospect pools, scoring, contact channels, permissions and BEM ingestion remain isolated. Live Founder/Tenant E2E and BEM receipts/read-back are NOT TESTED.
- Shared `RADAR_SERVICE_KEY` fallback for Founder ingest remains a credential separation follow-up. No ad-hoc rotation; require dual-key migration and rollback.


## 43. Radar first-customer acceptance and manual delivery — 2026-12-26
- Current Radar main after release-plan docs: `a4964f66db8144b37ab33fc00cbc5a6741106402`; 0 open PRs. Active Worker remains `439e7539` at 100%. No runtime code changed in the documentation commit.
- Radar CI only runs on PR or `workflow_dispatch`; no current-main CI run is present. Do not report it green without a manual dispatch result.
- Founder automatic outreach remains false. Tenant/Founder outbound email or WhatsApp must not be described as active merely because a manual click-to-chat link exists. Manual link is user-driven, not server dispatch. Preserve Founder/Tenant separation and consent gates.
- The detailed test order is in `docs/PLAN_FOUNDER_TENANT_FIRST_CUSTOMER_2026-12-26.md`; no live outreach, BEM production write or paid provider use was performed.


## 44. Current documentation HEAD reconciliation — 2026-12-26
- Latest Radar main HEAD after the release-plan/QA documentation commit: `ac2ef1e22c8ba53e403dd036e104a19f96819a3b`. The previous `a4964f6` SHA in §43 is the parent checkpoint, not current HEAD.
- This commit is documentation-only; no Worker code changed and no deployment was needed. Active Worker remains `439e7539` at 100%.
- 0 open PRs. Radar CI remains PR/workflow_dispatch only; no current-main run is available. Founder/Tenant live acceptance and BEM receipt/read-back remain open.


## 45. Radar main final checkpoint — 2026-12-26
- Current main HEAD: `19646c24b79eb15b607310140f9466365a759932`. This is documentation-only after the operational release checklist; runtime remains unchanged.
- Active Worker version `439e7539-5eb1-4e9b-912a-7ea4421253e1` remains at 100%. 0 open PRs.
- No exact-current-main CI run. Workflow only runs on PR or manual dispatch. Do not report Radar CI green for this SHA.

 
## Mandato operativo vigente — construcción continua
- La sección 0.36 del plan maestro de LocalFlowPro gobierna las prioridades del programa. El cierre histórico de fases y los objetivos de piloto/adquisición no son gates ni límites al desarrollo técnico.
- Sin fechas límite ni plazos. No priorizar marketing/adquisición salvo petición explícita; continuar capacidades, contratos, motores, infraestructura y preparación agentic sin esperar clientes/outcomes.
- Mantener Founder/Tenant/Public aislados. Radar conserva discovery/evidencia original; BEM conserva memoria operacional canónica y outcomes; tenant identity/ownership procede de auth/profile verificados por Bvelt; Brain no es base paralela.
- Separar M1–M5 por capacidad y fixtures de datos reales. No declarar Tenant learning/E2E hasta disponer de receipt/read-back y evidencia de scope correcta.
- La cuenta tiene 10/10 bases D1 Free; Radar es el principal consumidor. Optimizar consultas y medir índices/paginación antes de proponer bases adicionales. No cambiar cascada Gemini/Groq ni model IDs.
- El siguiente paso técnico vigente está en la sección 0.36 del plan maestro; no integrar ramas divergentes completas.
