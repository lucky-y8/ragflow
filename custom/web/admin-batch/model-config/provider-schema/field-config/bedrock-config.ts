/*
 * Copyright 2026 The InfiniFlow Authors. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0.
 * http://www.apache.org/licenses/LICENSE-2.0
 */
import { FormFieldType } from "@/components/dynamic-form";
import { LLMFactory } from "@/constants/llm";
import { BedrockRegionList } from "../../bedrock-regions";
import type { ProviderConfig } from "../types";

// Copy the settings card's authentication modes into the batch draft form.
// 将设置卡片的认证方式复制到批量草稿表单，只提交当前模式的凭据。
export const BedrockConfig: ProviderConfig = {
  llmFactory: LLMFactory.Bedrock,
  title: "Bedrock",
  fields: [
    {
      name: "instance_name",
      label: "instanceName",
      type: FormFieldType.Text,
      required: true,
      placeholder: "instanceNameMessage",
    },
    {
      name: "auth_mode",
      label: "dataSourceFieldAuthentication",
      type: FormFieldType.Select,
      required: true,
      defaultValue: "access_key_secret",
      translateOptions: true,
      options: [
        { label: "awsAuthModeAccessKeySecret", value: "access_key_secret" },
        { label: "awsAuthModeIamRole", value: "iam_role" },
        { label: "awsAuthModeAssumeRole", value: "assume_role" },
        { label: "apiKey", value: "bedrock_api_key" },
      ],
    },
    {
      name: "bedrock_ak",
      label: "awsAccessKeyId",
      type: FormFieldType.Password,
      required: true,
      autoComplete: "new-password",
      shouldRender: (values) => values.auth_mode === "access_key_secret",
    },
    {
      name: "bedrock_sk",
      label: "awsSecretAccessKey",
      type: FormFieldType.Password,
      required: true,
      autoComplete: "new-password",
      shouldRender: (values) => values.auth_mode === "access_key_secret",
    },
    {
      name: "aws_role_arn",
      label: "awsRoleArn",
      type: FormFieldType.Text,
      required: true,
      placeholder: "awsRoleArnMessage",
      shouldRender: (values) => values.auth_mode === "iam_role",
    },
    {
      name: "bedrock_api_key",
      label: "apiKey",
      type: FormFieldType.Password,
      required: true,
      autoComplete: "new-password",
      shouldRender: (values) => values.auth_mode === "bedrock_api_key",
    },
    {
      name: "bedrock_region",
      label: "bedrockRegion",
      type: "inputSelect",
      required: true,
      placeholder: "bedrockRegionMessage",
      options: BedrockRegionList.map((region) => ({ label: region, value: region })),
    },
  ],
  submitTransform: (values) => {
    const credentials: Record<string, unknown> = {
      auth_mode: values.auth_mode,
      bedrock_region: values.bedrock_region,
    };
    if (values.auth_mode === "access_key_secret") {
      credentials.bedrock_ak = values.bedrock_ak;
      credentials.bedrock_sk = values.bedrock_sk;
    } else if (values.auth_mode === "iam_role") credentials.aws_role_arn = values.aws_role_arn;
    else if (values.auth_mode === "bedrock_api_key")
      credentials.bedrock_api_key = values.bedrock_api_key;
    return { api_key: credentials, base_url: "", region: "default" };
  },
};
