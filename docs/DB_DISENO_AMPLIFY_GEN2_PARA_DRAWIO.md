# Diseño de base de datos Oráculo — Amplify Gen 2 (para Draw.io)

> Documento de especificación para que un agente (Grok u otro) genere el diagrama ER en **draw.io**.
>
> **Fuente de verdad del schema:** `amplify/data/resource.ts`  
> **Referencia histórica:** `_000_INCEPTION/DB_ER_Oraculo_V10.drawio.png`  
> **Backend consumidor:** FastAPI `geoMapasDocker` (AppSync GraphQL)  
> **Fecha de especificación:** 2026-12-10

---

## 1. Objetivo del diagrama

Crear un diagrama ER (Entity-Relationship) en draw.io que represente el **nuevo modelo de datos de Oráculo en Amplify Gen 2** (AppSync + DynamoDB), no el MySQL legado.

El diagrama debe mostrar:

1. Todas las entidades (modelos) del schema Gen 2.
2. Campos con tipo Amplify / DynamoDB lógico.
3. Relaciones `hasMany` / `belongsTo` con cardinalidad.
4. Qué entidades se escriben con **JWT**, **API key** o **IAM** del backend.
5. Separación visual opcional: dominio **Core Oráculo** vs dominio **Topologías / Modelos IA** vs dominio **Cuotas**.
6. Nota de qué queda **fuera** (sigue en MySQL).

---

## 2. Stack y convenciones

| Aspecto | Valor |
|---|---|
| Producto Amplify | Gen 2 — API GraphQL `OraculoApi` |
| Persistencia | DynamoDB (vía Amplify Data) |
| Auth Cognito | User pool referenciado (`us-east-1_D6a0Qt0RG`) |
| IDs | String UUID (Amplify). En create, el caller puede fijar `id` (ids compartidos entre apps). |
| Timestamps | Amplify agrega automáticamente `id`, `createdAt`, `updatedAt` a **todo** modelo |
| JSON | Campos `a.json()` → AWSJSON (string JSON en wire) |
| Límite item | DynamoDB **400 KB** por item (`parameters` / `result` grandes → S3) |
| Migración | **Sin migración de datos**: Gen 2 arranca vacío |

### Tipos Amplify → cómo dibujarlos

| Tipo en `resource.ts` | Etiqueta en el diagrama |
|---|---|
| `a.string()` | String |
| `a.id()` / `a.id().required()` | ID (FK o PK lógica) |
| `a.boolean()` / `.default(true)` | Boolean |
| `a.integer()` | Int |
| `a.float()` | Float |
| `a.date()` | Date (YYYY-MM-DD) |
| `a.datetime()` | DateTime (ISO) |
| `a.json()` | JSON / AWSJSON |

---

## 3. Dominios (sugerencia de layout Draw.io)

Organizar en **3 swimlanes / grupos** horizontales o verticales:

```
┌──────────────────────────── CORE ORÁCULO ────────────────────────────┐
│  User · UserWorkspace · Project · Workspace · Analysis · AnalysisState │
└──────────────────────────────────────────────────────────────────────┘

┌──────────────────── TOPOLOGÍAS / MODELOS IA ─────────────────────────┐
│  SatelliteTopology · ModelAI · SatelliteTopologyModelAI               │
│  SatelliteTopologyAnalysis                                            │
└──────────────────────────────────────────────────────────────────────┘

┌──────────────────────── CUOTAS / TOKENS ─────────────────────────────┐
│  AnalysisQuota · TokenUsage                                           │
└──────────────────────────────────────────────────────────────────────┘
```

Colores sugeridos:

- Core: azul
- Topologías/IA: verde
- Cuotas: naranja
- Entidades solo-lectura para usuario (escritura IAM): borde punteado rojo

---

## 4. Entidades y campos

> En todas las entidades: incluir `id` (PK), `createdAt`, `updatedAt` (Amplify).

### 4.1 User

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK (suele ser el username Cognito) |
| name | String | |
| role | String | Rol global opcional |
| userWorkspace | hasMany → UserWorkspace | |

### 4.2 UserWorkspace (membresía)

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| userOwnerId | ID **required** | FK → User |
| workspaceId | ID **required** | FK → Workspace |
| role | String | Valores de negocio: `OWNER` \| `EDITOR` \| `VIEWER` |
| is_public | Boolean | Flag de membresía / visibilidad (legado del modelo V10) |
| userOwner | belongsTo → User | |
| workspace | belongsTo → Workspace | |

**Reglas de negocio (validadas en FastAPI, no en AppSync):**

- Solo `OWNER` / `EDITOR` editan (guardar análisis).
- `VIEWER` solo lectura.
- Workspaces `is_public=true` pueden verse como rol efectivo `PUBLIC` (no free users).

### 4.3 Project

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK (compartido entre apps; se puede setear en create) |
| name | String | Nombre del proyecto |
| status | String | Ej. `activo` / archivado |
| trees | JSON | Datos de árboles / estructura |
| topologies | JSON | Topologías asociadas (payload) |
| workspaces | hasMany → Workspace | |

**Antes (MySQL):** `_proyectos` (`proyecto_nombre`, `proyecto_descripcion`, `proyecto_id_externo`, …).

### 4.4 Workspace

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| name | String | Nombre del workspace |
| status | String | `activo` / `active` (editable) vs archivado |
| is_public | Boolean | Visibilidad del workspace |
| projectId | ID | FK → Project |
| project | belongsTo → Project | |
| userWorkspace | hasMany → UserWorkspace | |
| analyses | hasMany → Analysis | |

**Antes (MySQL):** `_workspaces` + owner en columna; ahora el owner es el miembro con `role=OWNER` en `UserWorkspace`.

### 4.5 Analysis (antes: consulta de análisis)

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK (= `consulta_id` en la API) |
| name | String | Nombre de la consulta |
| is_editable | Boolean | |
| type | String | `SATELLITE` (export) \| `AI_MANAGER` (IA) — derivado de parámetros |
| geo_JSON_polygon | JSON | Geometría AOI |
| start_date | Date | |
| end_date | Date | |
| s3_src_output_image | String | Ruta/clave S3 de salida |
| location | String | Ubicación / etiqueta (máx ~100 en API) |
| source | String | `internal` \| `external` |
| parameters | JSON | Parámetros de la consulta (AOI, satélite, escenas, pipeline…) |
| external_id | String | ID externo |
| external_polygons | JSON | |
| response_external_id | String | |
| result | JSON | Resultado (cuidado 400 KB) |
| result_converted_image | JSON | Preview / imagen convertida |
| model_id | String | |
| model_name | String | |
| model_description | String | |
| model_version | String | |
| model_document_link | String | |
| model_api_link | String | |
| blockchain_tx_hash | String | |
| projectId | ID | FK lógica a Project (puede ir null) |
| workspaceId | ID | FK → Workspace (**opcional**: API externa sin workspace) |
| workspace | belongsTo → Workspace | |
| states | hasMany → AnalysisState | |
| satelliteTopologyAnalyses | hasMany → SatelliteTopologyAnalysis | |

**Escritura:** IAM del backend FastAPI (`service=True`).  
**Antes (MySQL):** `_consultasAnalisis`.

#### Mapeo API ↔ Analysis

| Campo API (consulta) | Campo Analysis |
|---|---|
| consulta_nombre | name |
| consulta_ubicacion | location |
| consulta_parametros | parameters |
| consulta_externa_poligonos | external_polygons |
| consulta_id_externa | external_id |
| respuesta_resultado | result |
| respuesta_resultado_imagen_convertida | result_converted_image |
| respuesta_identificador_externo | response_external_id |
| modelo_id / name / description / version / links | model_* |
| blockchain_hash_transaccion | blockchain_tx_hash |
| proyecto_id | projectId |
| (derivado) workspace_id en parámetros | workspaceId |
| (derivado) tipo export/ia | type |
| (derivado) AOI geometry | geo_JSON_polygon |

### 4.6 AnalysisState (historial de estados)

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| analysisId | ID **required** | FK → Analysis |
| status | String **required** | Ver valores abajo |
| date | DateTime **required** | |
| username | String | user o api_credential |
| observations | String | |
| actor_type | String | `user` \| `system` \| `api_client` |
| analysis | belongsTo → Analysis | |

**Valores típicos de `status`:**  
`registrado` · `procesando` · `completado` · `certificado_blockchain` · `error`

**Escritura:** IAM. Borrar Analysis implica borrar primero sus AnalysisState.  
**Antes (MySQL):** `_consulta_estados`.

### 4.7 SatelliteTopology

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| type | String | |
| name | String | |
| description | String | |
| is_model | Boolean | |
| satelliteTopologyParentId | ID | Auto-relación (árbol) |
| satelliteTopologyParent | belongsTo → SatelliteTopology | |
| satelliteTopology | hasMany → SatelliteTopology | Hijos |
| satelliteTopologyModelsAs | hasMany → SatelliteTopologyModelAI | |
| satelliteTopologyAnalyses | hasMany → SatelliteTopologyAnalysis | |

**Auth extra:** API key puede **crear** (seed) además de leer.

### 4.8 ModelAI

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| group | String | |
| name | String | |
| description | String | |
| version | String | |
| document_link | String | |
| api_latest | Boolean | |
| api_link | String | |
| is_approved | Boolean | |
| tokens_cost_txt | String | |
| cost_tokens | Int | |
| modelAIParentId | ID | Auto-relación |
| modelAIParent | belongsTo → ModelAI | |
| modelAI | hasMany → ModelAI | Hijos |
| satelliteTopologyModels | hasMany → SatelliteTopologyModelAI | |
| satelliteTopologyAnalyses | hasMany → SatelliteTopologyAnalysis | |

### 4.9 SatelliteTopologyModelAI (N:M Topology ↔ ModelAI)

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| satelliteTopologyId | ID **required** | FK |
| modelAIId | ID **required** | FK |
| satelliteTopology | belongsTo | |
| modelAI | belongsTo | |

### 4.10 SatelliteTopologyAnalysis (vínculo análisis–topología–modelo)

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| satelliteTopologyId | ID **required** | FK |
| analysisId | ID **required** | FK |
| modelAIId | ID **required** | FK |
| satelliteTopology / analysis / modelAI | belongsTo | |

### 4.11 AnalysisQuota

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| groupName | String **required** | Grupo Cognito (ej. premium, analista) |
| monthlyLimit | Float **required** | Cupo mensual de tokens |
| active | Boolean | default `true` |

**Índice secundario:** `groupName`  
**Auth:** usuarios autenticados **solo READ**. Escritura **solo IAM** backend.  
**Antes (MySQL):** `_analisis_cuotas` (antes límite diario → ahora mensual).

### 4.12 TokenUsage

| Campo | Tipo | Notas |
|---|---|---|
| id | ID | PK |
| username | String **required** | |
| groupName | String | |
| usedAt | DateTime **required** | |
| consultaId | String | id Analysis |
| pipeline | String | ej. biomass, cobertura, ndvi |
| model | String | |
| step | Int | Paso del pipeline |
| areaKm2 | Float | |
| tokens | Float **required** | Consumo |

**Índices secundarios:** `username`, `groupName`  
**Auth:** autenticados solo READ; escritura IAM.  
**Antes (MySQL):** `_analisis_cuotas_uso_diario` (modelo distinto: ahora evento de consumo por paso).

---

## 5. Relaciones (cardinalidad para Draw.io)

Usar notación crow’s foot o 1 / N.

| Desde | Relación | Hacia | Cardinalidad | FK |
|---|---|---|---|---|
| Project | tiene | Workspace | 1 : N | Workspace.projectId |
| Workspace | tiene | UserWorkspace | 1 : N | UserWorkspace.workspaceId |
| User | tiene | UserWorkspace | 1 : N | UserWorkspace.userOwnerId |
| User | N : M | Workspace | vía UserWorkspace | — |
| Workspace | tiene | Analysis | 1 : N (Analysis.workspaceId opcional) | Analysis.workspaceId |
| Analysis | tiene | AnalysisState | 1 : N | AnalysisState.analysisId |
| SatelliteTopology | padre/hijo | SatelliteTopology | 1 : N | satelliteTopologyParentId |
| ModelAI | padre/hijo | ModelAI | 1 : N | modelAIParentId |
| SatelliteTopology | N : M | ModelAI | vía SatelliteTopologyModelAI | ambos FK |
| SatelliteTopology | — | SatelliteTopologyAnalysis | 1 : N | |
| Analysis | — | SatelliteTopologyAnalysis | 1 : N | |
| ModelAI | — | SatelliteTopologyAnalysis | 1 : N | |

**Nota:** `Analysis.projectId` es denormalizado (también puede inferirse vía Workspace→Project). Dibujar como FK lógica punteada a Project.

---

## 6. Autorización (capa a dibujar como leyenda)

### Default del schema

- **Cognito authenticated:** CRUD
- **API key:** READ

### Excepciones

| Modelo | Usuario JWT | API key | IAM backend |
|---|---|---|---|
| Project, Workspace, User, UserWorkspace | CRUD | READ | (bypass si se usa) |
| SatelliteTopology | CRUD | READ + **CREATE** (seed) | — |
| Analysis, AnalysisState | CRUD en reglas, pero **backend escribe con IAM** | READ | **WRITE principal** |
| AnalysisQuota, TokenUsage | **READ only** | no (efectivo) | **WRITE exclusivo** |

**Importante para el diagrama (caja de texto):**

> Los roles OWNER/EDITOR/VIEWER y la privacidad de workspaces se validan en **FastAPI** (`workspace_access.py`), no con reglas finas por registro en AppSync. Cualquier usuario autenticado podría escribir directo en AppSync sobre Project/Workspace/Analysis si conoce GraphQL; el producto asume acceso vía API.

**IAM users de servicio:** listados en `amplify/backend.ts` → `API_SERVICE_IAM_USERS` (ej. `ts_oraculo_mauricio`).

---

## 7. Qué NO entra en este diagrama (sigue MySQL / otros)

Marcar en un recuadro “Fuera de Amplify Gen 2 / sigue MySQL”:

| Dominio | Tablas / notas |
|---|---|
| IoT | `_dispositivos_iot`, `_grupos_iot`, `_mediciones_iot`, relaciones |
| Constructor de fórmulas | categorías, variables, fórmulas, historial |
| Permisos de rutas / API credentials | `_route_permissions`, `_api_credentials`, etc. |
| GraphQL Gen 1 | flujos que aún usan `queries.graphql` |

Las tablas MySQL `_proyectos`, `_workspaces`, `_workspace_miembros`, `_consultasAnalisis`, `_consulta_estados`, `_analisis_cuotas` **ya no las usa el backend** (código apunta a Gen 2), pero pueden existir físicamente en MySQL.

---

## 8. Comparación MySQL → Gen 2 (para notas del diagrama)

| MySQL | Gen 2 | Cambio clave |
|---|---|---|
| `_proyectos` (int AI) | `Project` (UUID) | id string compartido |
| `_workspaces` | `Workspace` | `is_public` en Workspace; owner vía membresía |
| `_workspace_miembros` | `UserWorkspace` | + `User`; role OWNER/EDITOR/VIEWER |
| `_consultasAnalisis` | `Analysis` | campos de modelo/resultado embebidos; + workspaceId/type/geo |
| `_consulta_estados` | `AnalysisState` | igual semántica |
| `_analisis_cuotas` (límite diario) | `AnalysisQuota` (monthlyLimit) | cupo **mensual** por grupo |
| `_analisis_cuotas_uso_diario` | `TokenUsage` | eventos de consumo por paso/pipeline/área |

---

## 9. Diagrama Mermaid de referencia (para validar el Draw.io)

```mermaid
erDiagram
  User ||--o{ UserWorkspace : "userOwnerId"
  Workspace ||--o{ UserWorkspace : "workspaceId"
  Project ||--o{ Workspace : "projectId"
  Workspace ||--o{ Analysis : "workspaceId"
  Analysis ||--o{ AnalysisState : "analysisId"
  Analysis ||--o{ SatelliteTopologyAnalysis : "analysisId"
  SatelliteTopology ||--o{ SatelliteTopology : "parent"
  ModelAI ||--o{ ModelAI : "parent"
  SatelliteTopology ||--o{ SatelliteTopologyModelAI : "topologyId"
  ModelAI ||--o{ SatelliteTopologyModelAI : "modelAIId"
  SatelliteTopology ||--o{ SatelliteTopologyAnalysis : "topologyId"
  ModelAI ||--o{ SatelliteTopologyAnalysis : "modelAIId"

  User {
    string id PK
    string name
    string role
  }

  UserWorkspace {
    string id PK
    string userOwnerId FK
    string workspaceId FK
    string role
    boolean is_public
  }

  Project {
    string id PK
    string name
    string status
    json trees
    json topologies
  }

  Workspace {
    string id PK
    string name
    string status
    boolean is_public
    string projectId FK
  }

  Analysis {
    string id PK
    string name
    boolean is_editable
    string type
    json geo_JSON_polygon
    date start_date
    date end_date
    string s3_src_output_image
    string location
    string source
    json parameters
    string external_id
    json external_polygons
    string response_external_id
    json result
    json result_converted_image
    string model_id
    string model_name
    string model_description
    string model_version
    string model_document_link
    string model_api_link
    string blockchain_tx_hash
    string projectId
    string workspaceId FK
  }

  AnalysisState {
    string id PK
    string analysisId FK
    string status
    datetime date
    string username
    string observations
    string actor_type
  }

  SatelliteTopology {
    string id PK
    string type
    string name
    string description
    boolean is_model
    string satelliteTopologyParentId FK
  }

  ModelAI {
    string id PK
    string group
    string name
    string description
    string version
    string document_link
    boolean api_latest
    string api_link
    boolean is_approved
    string tokens_cost_txt
    int cost_tokens
    string modelAIParentId FK
  }

  SatelliteTopologyModelAI {
    string id PK
    string satelliteTopologyId FK
    string modelAIId FK
  }

  SatelliteTopologyAnalysis {
    string id PK
    string satelliteTopologyId FK
    string analysisId FK
    string modelAIId FK
  }

  AnalysisQuota {
    string id PK
    string groupName
    float monthlyLimit
    boolean active
  }

  TokenUsage {
    string id PK
    string username
    string groupName
    datetime usedAt
    string consultaId
    string pipeline
    string model
    int step
    float areaKm2
    float tokens
  }
```

---

## 10. Instrucciones concretas para generar el Draw.io

1. Crear archivo `DB_ER_Oraculo_Amplify_Gen2.drawio`.
2. Usar plantilla **Entity Relation** de draw.io (formas de entidad con compartimentos: nombre / atributos / PK-FK).
3. Tres contenedores (swimlanes): Core · Topologías/IA · Cuotas.
4. Cada entidad: título = nombre del modelo; atributos con tipo; marcar **PK** y **FK**.
5. Líneas de relación con cardinalidad `1` y `N` (o crow’s foot).
6. Leyenda de auth (JWT / API key / IAM) con colores o iconos.
7. Recuadro “Fuera de alcance: MySQL IoT / fórmulas / permisos”.
8. Título del diagrama: **Oráculo — ER Amplify Gen 2 (OraculoApi)**.
9. Pie: “Schema: `amplify/data/resource.ts` · Sin migración MySQL · IDs UUID”.
10. Opcional: segunda página con el **mapeo MySQL → Gen 2** (tabla de la sección 8).

### Checklist de entidades (12)

- [ ] User  
- [ ] UserWorkspace  
- [ ] Project  
- [ ] Workspace  
- [ ] Analysis  
- [ ] AnalysisState  
- [ ] SatelliteTopology  
- [ ] ModelAI  
- [ ] SatelliteTopologyModelAI  
- [ ] SatelliteTopologyAnalysis  
- [ ] AnalysisQuota  
- [ ] TokenUsage  

---

## 11. Estado de despliegue (contexto, no dibujar como entidad)

El schema Gen 2 **expandido** (p. ej. `Workspace.is_public`, `UserWorkspace.role`, campos extendidos de `Analysis`, modelos `AnalysisState` / `AnalysisQuota` / `TokenUsage`) está en el código, pero el **AppSync live** puede seguir en un schema anterior hasta que se ejecute:

```sh
cd ts_be_oraculo_api_gen2
aws sso login --profile terrasacha-amplify-admin
npm run sandbox:once
```

El diagrama debe representar el **diseño objetivo (nuevo)**, no el schema live incompleto.

---

## 12. Archivos de referencia en el repo

| Archivo | Contenido |
|---|---|
| `amplify/data/resource.ts` | Schema Gen 2 completo |
| `amplify/backend.ts` | IAM service users + S3 models bucket |
| `amplify/auth/resource.ts` | Cognito referenciado |
| `geoMapasDocker/AMPLIFY_GEN2.md` | Persistencia backend y auth |
| `geoMapasDocker/database/graphql/queries_gen2.graphql` | Operaciones GraphQL |
| `geoMapasDocker/app/services/graphql/oraculo_gen2.py` | Project/Workspace/cuotas |
| `geoMapasDocker/app/services/graphql/consulta_repository.py` | Analysis / State |
| `geoMapasDocker/app/services/workspace_access.py` | Roles OWNER/EDITOR/VIEWER |
| `_000_INCEPTION/DB_ER_Oraculo_V10.drawio.png` | ER histórico V10 |

---

## 13. Prompt sugerido para Grok (copiar/pegar)

```
Usa el documento DB_DISENO_AMPLIFY_GEN2_PARA_DRAWIO.md completo como única fuente.

Genera un diagrama ER en formato draw.io (.drawio / XML de diagrams.net) del nuevo
modelo Amplify Gen 2 de Oráculo (OraculoApi):

- Incluye las 12 entidades con todos los campos y tipos.
- Marca PK/FK y relaciones 1:N / N:M.
- Tres grupos: Core Oráculo, Topologías/Modelos IA, Cuotas/Tokens.
- Leyenda de auth JWT vs API key vs IAM.
- Recuadro de lo que permanece en MySQL.
- Título: Oráculo — ER Amplify Gen 2 (OraculoApi).
- No inventes campos que no estén en el documento.
- Representa el diseño objetivo del resource.ts, no el schema live antiguo.
```
