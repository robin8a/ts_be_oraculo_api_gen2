import { type ClientSchema, a, defineData } from '@aws-amplify/backend';

/**
 * Oraculo data model from DB_ER_Oraculo_V10.
 *
 * Project and Workspace ids are shared across apps. Callers set `id`
 * on create to that shared value.
 *
 * Auth:
 * - Cognito user pool (default): create, read, update, delete
 * - API key: read
 * - SatelliteTopology also allows API key create (seed)
 * - TokenUsage / AnalysisQuota: signed-in users can only read. Writes come
 *   from the FastAPI backend through IAM (see API_SERVICE_IAM_USERS in
 *   amplify/backend.ts); IAM principals bypass model rules
 */
const schema = a
  .schema({
    User: a.model({
      name: a.string(),
      role: a.string(),
      userWorkspace: a.hasMany('UserWorkspace', 'userOwnerId'),
    }),

    UserWorkspace: a.model({
      is_public: a.boolean(),
      role: a.string(),
      userOwnerId: a.id().required(),
      userOwner: a.belongsTo('User', 'userOwnerId'),
      workspaceId: a.id().required(),
      workspace: a.belongsTo('Workspace', 'workspaceId'),
    }),

    Project: a.model({
      name: a.string(),
      status: a.string(),
      trees: a.json(),
      topologies: a.json(),
      workspaces: a.hasMany('Workspace', 'projectId'),
    }),

    Workspace: a.model({
      name: a.string(),
      status: a.string(),
      is_public: a.boolean(),
      projectId: a.id(),
      project: a.belongsTo('Project', 'projectId'),
      userWorkspace: a.hasMany('UserWorkspace', 'workspaceId'),
      analyses: a.hasMany('Analysis', 'workspaceId'),
    }),

    Analysis: a.model({
      name: a.string(),
      is_editable: a.boolean(),
      type: a.string(),
      geo_JSON_polygon: a.json(),
      start_date: a.date(),
      end_date: a.date(),
      s3_src_output_image: a.string(),
      // Analysis run tracked by the FastAPI backend (model, parameters, result).
      location: a.string(),
      source: a.string(),
      parameters: a.json(),
      external_id: a.string(),
      external_polygons: a.json(),
      response_external_id: a.string(),
      result: a.json(),
      result_converted_image: a.json(),
      model_id: a.string(),
      model_name: a.string(),
      model_description: a.string(),
      model_version: a.string(),
      model_document_link: a.string(),
      model_api_link: a.string(),
      blockchain_tx_hash: a.string(),
      projectId: a.id(),
      // Optional: analyses registered by external API clients have no workspace.
      workspaceId: a.id(),
      workspace: a.belongsTo('Workspace', 'workspaceId'),
      states: a.hasMany('AnalysisState', 'analysisId'),
      satelliteTopologyAnalyses: a.hasMany(
        'SatelliteTopologyAnalysis',
        'analysisId',
      ),
    }),

    AnalysisState: a.model({
      analysisId: a.id().required(),
      analysis: a.belongsTo('Analysis', 'analysisId'),
      status: a.string().required(),
      date: a.datetime().required(),
      username: a.string(),
      observations: a.string(),
      actor_type: a.string(),
    }),

    SatelliteTopology: a
      .model({
        type: a.string(),
        name: a.string(),
        description: a.string(),
        is_model: a.boolean(),
        satelliteTopologyParentId: a.id(),
        satelliteTopologyParent: a.belongsTo(
          'SatelliteTopology',
          'satelliteTopologyParentId',
        ),
        satelliteTopology: a.hasMany(
          'SatelliteTopology',
          'satelliteTopologyParentId',
        ),
        satelliteTopologyModelsAs: a.hasMany(
          'SatelliteTopologyModelAI',
          'satelliteTopologyId',
        ),
        satelliteTopologyAnalyses: a.hasMany(
          'SatelliteTopologyAnalysis',
          'satelliteTopologyId',
        ),
      })
      .authorization((allow) => [
        allow.authenticated().to(['read', 'create', 'update', 'delete']),
        allow.publicApiKey().to(['read', 'create']),
      ]),

    SatelliteTopologyModelAI: a.model({
      satelliteTopologyId: a.id().required(),
      satelliteTopology: a.belongsTo('SatelliteTopology', 'satelliteTopologyId'),
      modelAIId: a.id().required(),
      modelAI: a.belongsTo('ModelAI', 'modelAIId'),
    }),

    ModelAI: a.model({
      group: a.string(),
      name: a.string(),
      description: a.string(),
      version: a.string(),
      document_link: a.string(),
      api_latest: a.boolean(),
      api_link: a.string(),
      is_approved: a.boolean(),
      tokens_cost_txt: a.string(),
      cost_tokens: a.integer(),
      modelAIParentId: a.id(),
      modelAIParent: a.belongsTo('ModelAI', 'modelAIParentId'),
      modelAI: a.hasMany('ModelAI', 'modelAIParentId'),
      satelliteTopologyModels: a.hasMany(
        'SatelliteTopologyModelAI',
        'modelAIId',
      ),
      satelliteTopologyAnalyses: a.hasMany(
        'SatelliteTopologyAnalysis',
        'modelAIId',
      ),
    }),

    SatelliteTopologyAnalysis: a.model({
      satelliteTopologyId: a.id().required(),
      satelliteTopology: a.belongsTo('SatelliteTopology', 'satelliteTopologyId'),
      analysisId: a.id().required(),
      analysis: a.belongsTo('Analysis', 'analysisId'),
      modelAIId: a.id().required(),
      modelAI: a.belongsTo('ModelAI', 'modelAIId'),
    }),

    AnalysisQuota: a
      .model({
        groupName: a.string().required(),
        monthlyLimit: a.float().required(),
        active: a.boolean().default(true),
      })
      .secondaryIndexes((index) => [index('groupName')])
      .authorization((allow) => [allow.authenticated().to(['read'])]),

    TokenUsage: a
      .model({
        username: a.string().required(),
        groupName: a.string(),
        usedAt: a.datetime().required(),
        consultaId: a.string(),
        pipeline: a.string(),
        model: a.string(),
        step: a.integer(),
        areaKm2: a.float(),
        tokens: a.float().required(),
      })
      .secondaryIndexes((index) => [index('username'), index('groupName')])
      .authorization((allow) => [allow.authenticated().to(['read'])]),
  })
  .authorization((allow) => [
    allow.authenticated().to(['read', 'create', 'update', 'delete']),
    allow.publicApiKey().to(['read']),
  ]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  name: 'OraculoApi',
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
    apiKeyAuthorizationMode: {
      expiresInDays: 365,
    },
  },
});
