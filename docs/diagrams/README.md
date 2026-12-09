# Diagramas

## Del sample a la decisión
```mermaid
flowchart LR
    A[Admin sube CSV y GeoJSON] --> B[NestJS crea ingesta borrador]
    B --> C[Pipeline Python: limpieza]
    C --> D[(PostgreSQL: edición en revisión)]
    D --> E{Admin revisa reporte y errores}
    E -->|rechaza con motivo| X[Edición rechazada]
    E -->|confirma publicar| F[Edición publicada]
    F --> G[Risk Engine OFICIAL-1]
    G --> H[Intervention Engine: plan por zona]
    G --> I[Mapa, lista y ficha]
    H --> J[Simulación antes/después e indicadores]
    H --> K[Notificaciones bonus]
```

## Publicar una edición
```mermaid
sequenceDiagram
    actor A as Admin
    participant U as React
    participant N as NestJS
    participant P as Pipeline Python
    A->>U: Sube inmuebles, hogares y zonas
    U->>N: POST /ingestas
    N->>P: Limpiar archivos
    P-->>N: Datos limpios y reporte de calidad
    N-->>U: Edición en revisión (totales y errores)
    A->>U: Publicar
    U-->>A: Modal «¿Desea reemplazar los datos existentes?»
    A->>U: Confirmar (en producción, con justificación si hay problemas graves)
    U->>N: POST /ingestas/{id}/publicar
    N-->>U: Edición publicada; la anterior queda restaurable
```

## Invitación de familia
```mermaid
sequenceDiagram
    actor Pl as Planificador
    actor F as Familia
    participant N as NestJS
    Pl->>N: POST /hogares/{id}/invitacion
    N-->>Pl: Enlace UUID v7 y QR (caduca en 7 días)
    Pl->>F: Entrega el QR en visita o por canal autorizado
    F->>N: Registro con el enlace
    N-->>F: Usuario familia vinculado al hogar
```

## Roles
```mermaid
flowchart TB
    admin[admin: datos, validación, KPIs, usuarios] --- planificador
    planificador[planificador: riesgo, plan, simulación, zonas de campo, invitaciones, notificaciones] --> campo[campo: visitas de su zona]
    planificador --> familia[familia: su ficha y consentimiento]
    publico[publico: agregados]
```
