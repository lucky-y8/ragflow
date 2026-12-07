import { adminRequest } from "@/services/admin-service";

export interface Endpoint {
  id: string;
  group:
    | "users"
    | "workspaces"
    | "keys"
    | "models"
    | "batches"
    | "datasets"
    | "documents"
    | "chunks"
    | "retrieval";
  method: string;
  path: string;
}

export interface Policy {
  name: string;
  version: number;
  enabled: boolean;
  all_scopes: boolean;
  scopes: string[];
  expires_at: string | null;
}

export interface KeyState extends Policy {
  id: number;
  hint: string;
  last_used_at: string | null;
  updated_at: string;
  updated_by: string;
}

export interface KeyList {
  keys: KeyState[];
  catalog: Endpoint[];
}

export interface KeyResult {
  id: number;
  version: number;
  token: string;
}

interface Envelope<T> {
  code: number;
  message: string;
  data: T;
}
const EndpointURL = "/api/v1/admin/platform-keys";

function unwrap<T>(body: Envelope<T>): T {
  if (body.code !== 0) throw new Error(body.message);
  return body.data;
}

export const PlatformKeyService = {
  async get(): Promise<KeyList> {
    return unwrap((await adminRequest.get<Envelope<KeyList>>(EndpointURL)).data);
  },
  async save(id: number | null, policy: Policy, rotate: boolean): Promise<KeyResult> {
    const response = await adminRequest.request<Envelope<KeyResult>>({
      method: id === null || rotate ? "post" : "put",
      url: id === null ? EndpointURL : `${EndpointURL}/${id}${rotate ? "/rotate" : ""}`,
      data: policy,
    });
    return unwrap(response.data);
  },
  async remove(id: number, version: number): Promise<void> {
    unwrap(
      (
        await adminRequest.delete<Envelope<null>>(`${EndpointURL}/${id}`, {
          data: { version },
        })
      ).data,
    );
  },
};
