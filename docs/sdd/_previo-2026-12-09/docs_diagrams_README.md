# Diagramas del sistema propuesto

## Del territorio a la decisión

```mermaid
flowchart LR
    A[Fuentes y archivos autorizados] --> B[Ingesta y control GIS]
    B -->|edición aceptada| C[(PostGIS)]
    B -->|rechazo| Q[Cuarentena y diagnóstico]
    C --> D[Riesgo versionado]
    D --> E[Plan y escenario]
    C --> F[Consulta espacial]
    F --> G[Mapa y tabla]
    E --> G
    G --> H[Borrador geográfico]
    I[(Contactos restringidos)] --> H
    H --> J[Aprobación humana]
    J --> K[Outbox y trabajador]
    K --> L[SMS o WhatsApp de prueba]
    L --> M[Callback y conciliación]
```

## Cambio de escenario

```mermaid
sequenceDiagram
    actor P as Planificadora
    participant U as Mapa y panel
    participant A as API
    participant R as Motor determinista
    P->>U: Elegir zona y medida
    U->>A: Parámetros y edición de referencia
    A->>R: Inmuebles, reglas y efecto declarado
    R-->>A: Antes, después, transiciones y excluidos
    A-->>U: Escenario versionado con supuestos
    U-->>P: Ranking, mapa y críticos que bajarían
```

La frontera entre escenario y borrador de aviso exige una acción humana explícita. Los roles y las transiciones de comunicaciones se detallan en el [motor de notificaciones](../sdd/11-notification-engine.md).
