import { defineBackend } from '@aws-amplify/backend';
import { Effect, Policy, PolicyStatement, User } from 'aws-cdk-lib/aws-iam';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { auth } from './auth/resource';
import { data } from './data/resource';

const MODELS_BUCKET = 'ts-oraculo-models';
const REGION = 'us-east-1';

const backend = defineBackend({
  auth,
  data,
});

const modelsBucket = Bucket.fromBucketArn(
  backend.stack,
  'OraculoModelsBucket',
  `arn:aws:s3:::${MODELS_BUCKET}`,
);

backend.addOutput({
  storage: {
    aws_region: REGION,
    bucket_name: MODELS_BUCKET,
    buckets: [
      {
        name: MODELS_BUCKET,
        bucket_name: modelsBucket.bucketName,
        aws_region: REGION,
        paths: {
          'models/*': {
            authenticated: ['get', 'list', 'write', 'delete'],
          },
          'analysis/*': {
            authenticated: ['get', 'list', 'write', 'delete'],
          },
        },
      },
    ],
  },
});

const modelsBucketPolicy = new Policy(backend.stack, 'OraculoModelsAuthPolicy', {
  statements: [
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
      resources: [
        `${modelsBucket.bucketArn}/models/*`,
        `${modelsBucket.bucketArn}/analysis/*`,
      ],
    }),
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['s3:ListBucket'],
      resources: [modelsBucket.bucketArn],
      conditions: {
        StringLike: {
          's3:prefix': ['models/', 'models/*', 'analysis/', 'analysis/*'],
        },
      },
    }),
  ],
});

backend.auth.resources.authenticatedUserIamRole.attachInlinePolicy(
  modelsBucketPolicy,
);

// IAM users the FastAPI backend (geoMapasDocker) signs its AppSync requests with.
// IAM principals bypass the model auth rules, so this is the only writer of
// TokenUsage / AnalysisQuota and the writer of Analysis / AnalysisState.
// Add the IAM user of every environment that runs the backend (DNT_AWS_ACCESS_KEY_ID).
const API_SERVICE_IAM_USERS = ['ts_oraculo_mauricio'];

const apiServicePolicy = new Policy(backend.stack, 'OraculoApiServicePolicy', {
  statements: [
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['appsync:GraphQL'],
      resources: [`${backend.data.resources.graphqlApi.arn}/*`],
    }),
  ],
});

API_SERVICE_IAM_USERS.forEach((userName) => {
  User.fromUserName(
    backend.stack,
    `OraculoApiServiceUser-${userName}`,
    userName,
  ).attachInlinePolicy(apiServicePolicy);
});
