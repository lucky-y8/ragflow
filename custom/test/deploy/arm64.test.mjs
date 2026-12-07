import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { renderDockerfile, renderDockerignore } from "../../deploy/arm64/k8s/prepare-build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const require = createRequire(path.join(root, "web/package.json"));
const yaml = require("js-yaml");
const read = (name) => readFileSync(path.join(root, name), "utf8");
const load = (name) => yaml.loadAll(read(`custom/deploy/arm64/k8s/${name}`));
const apps = load("apps.yaml");
const migration = load("migrate.yaml");
const nats = load("nats.yaml");
const middleware = load("middleware.yaml");
const config = load("config.yaml.in")[0];

test("custom build includes the imported Go packages and frontend, without a git bind", () => {
  const dockerfile = renderDockerfile(read("Dockerfile"));
  const goFiles = [
    "internal/router/router.go",
    "internal/server/admin/server.go",
    "internal/handler/auth.go",
    "internal/dao/database.go",
    "internal/service/user.go",
    "custom/httpapi/routes.go",
    "custom/httpapi/related.go",
    "custom/index/scroll.go",
  ];
  for (const file of goFiles) {
    for (const match of read(file).matchAll(/"ragflow\/(custom\/[^"/]+)(?:\/[^"\n]*)?"/g)) {
      assert.ok(dockerfile.includes(`COPY ${match[1]} ${match[1]}`), match[1]);
      assert.ok(renderDockerignore().split("\n").includes(`!${match[1]}/**`), match[1]);
    }
  }
  assert.match(dockerfile, /COPY custom\/web custom\/web/);
  assert.ok(dockerfile.includes("FROM --platform=$BUILDPLATFORM ${WEB_RUNNER} AS web-builder"));
  assert.ok(dockerfile.includes("FROM runner-${TARGETARCH} AS go-builder"));
  assert.match(dockerfile, /ln -s ..\/..\/web\/node_modules custom\/web\/node_modules/);
  assert.doesNotMatch(
    dockerfile,
    /source=\.git|COPY custom custom|COPY custom\/runtime|COPY docker\/entrypoint/,
  );
  assert.match(dockerfile, /ENTRYPOINT \["\/ragflow\/bin\/ragflow_server"\]/);
  assert.match(dockerfile, /DEPS_PLATFORM=linux\/amd64/);
  assert.equal((dockerfile.match(/timeout 30s/g) ?? []).length, 2);
  assert.throws(
    () => renderDockerfile(read("Dockerfile").replace("COPY cmd cmd", "COPY cmd /cmd")),
    /integration point changed/,
  );
  const ignore = renderDockerignore();
  assert.ok(ignore.includes("**\n!Dockerfile"));
  for (const excluded of [
    "custom/runtime",
    "conf/*service_conf*",
    "web/.env*.local",
    "**/node_modules",
    "**/.git",
  ]) {
    assert.ok(ignore.split("\n").includes(excluded));
  }
});

test("service selectors and named ports resolve to real containers", () => {
  const objects = [...apps, ...nats, ...middleware];
  for (const item of [...objects, ...migration, config])
    assert.equal(item.metadata.namespace, "maas-rag");
  const workloads = objects.filter((x) => ["Deployment", "StatefulSet"].includes(x.kind));
  for (const service of objects.filter((x) => x.kind === "Service")) {
    const targets = workloads.filter((w) =>
      Object.entries(service.spec.selector).every(
        ([k, v]) => w.spec.template.metadata.labels[k] === v,
      ),
    );
    assert.equal(targets.length, 1, service.metadata.name);
    const ports = targets[0].spec.template.spec.containers.flatMap((c) => c.ports ?? []);
    for (const port of service.spec.ports)
      assert.ok(
        ports.some((p) => p.name === port.targetPort),
        port.name,
      );
    for (const port of service.spec.ports)
      assert.equal(port.nodePort, undefined, "do not steal old NodePorts");
  }
  for (const workload of workloads) {
    const labels = workload.spec.template.metadata.labels;
    for (const [k, v] of Object.entries(workload.spec.selector.matchLabels))
      assert.equal(labels[k], v);
  }
});

test("one application Pod contains all roles and addresses its own admin", () => {
  const workloads = apps.filter((item) => item.kind === "Deployment");
  assert.equal(workloads.length, 1);
  const app = workloads[0];
  assert.equal(app.metadata.name, "ragflow-v100");
  assert.equal(app.spec.replicas, 1);
  const { containers } = app.spec.template.spec;
  assert.deepEqual(containers.map((c) => c.name).sort(), [
    "admin",
    "api",
    "ingestor",
    "nginx",
    "syncer",
  ]);
  assert.equal(new Set(containers.map((c) => c.image)).size, 1);
  for (const c of containers.filter((c) => c.name !== "nginx")) {
    assert.equal(c.args[c.args.indexOf("--name") + 1], "$(POD_NAME)-" + c.name);
    const log = c.volumeMounts.find((v) => v.mountPath === "/ragflow/logs");
    assert.equal(log.subPath, c.name);
    if (c.name !== "admin")
      assert.equal(c.args[c.args.indexOf("--admin-host") + 1], "127.0.0.1:9381");
  }
});

test("all Go workloads use ARM64, direct environment values, and the mounted ConfigMap", () => {
  const modes = [];
  const sharedKeys = new Set();
  const cli = read("cmd/ragflow_server.go");
  for (const item of [...apps, ...migration]) {
    assert.equal(item.status, undefined);
    assert.equal(item.metadata.managedFields, undefined);
    if (!item.spec?.template) continue;
    const spec = item.spec.template.spec;
    assert.equal(spec.nodeSelector["kubernetes.io/arch"], "arm64");
    assert.equal(spec.imagePullSecrets, undefined);
    for (const c of spec.containers.filter((c) => c.name !== "nginx")) {
      assert.deepEqual(c.command, ["/ragflow/bin/ragflow_server"]);
      modes.push(c.args[0]);
      for (const flag of c.args.filter((arg) => arg.startsWith("--"))) {
        assert.ok(cli.includes(`"${flag.slice(2)}"`), `unknown flag ${flag}`);
      }
      assert.ok(c.image.endsWith(":v1.0.0-dev-arm64"));
      assert.equal(c.envFrom, undefined);
      assert.equal(new Set(c.env.map((e) => e.name)).size, c.env.length);
      const key = c.env.find((e) => e.name === "RAGFLOW_SECRET_KEY");
      assert.equal(key.valueFrom, undefined);
      assert.ok(typeof key.value === "string" && key.value.length > 0);
      sharedKeys.add(key.value);
      const mount = c.volumeMounts.find((v) => v.mountPath === "/ragflow/conf/service_conf.yaml");
      assert.equal(mount.readOnly, true);
      const volume = spec.volumes.find((v) => v.name === mount.name);
      assert.equal(volume.secret, undefined);
      assert.equal(volume.configMap.name, config.metadata.name);
      assert.ok(config.data[mount.subPath]);
      assert.ok(c.volumeMounts.some((v) => v.mountPath === "/ragflow/logs"));
      for (const probe of ["startupProbe", "readinessProbe", "livenessProbe"]) {
        if (c[probe]) assert.ok(c.ports.some((p) => p.name === c[probe].httpGet.port));
      }
    }
  }
  assert.equal(sharedKeys.size, 1, "all service modes must use the same shared key");
  assert.deepEqual(modes.sort(), ["--admin", "--api", "--ingestor", "--migrate", "--syncer"]);
  assert.equal(migration[0].spec.backoffLimit, 0);
  assert.equal(migration[0].spec.template.spec.restartPolicy, "Never");
});

test("NATS persists JetStream and isolates ingress; config preserves the selected engines", () => {
  const stateful = nats.find((x) => x.kind === "StatefulSet");
  const container = stateful.spec.template.spec.containers[0];
  assert.equal(container.image, "10.224.32.103:32443/maas/nats:2.14.2-arm64");
  assert.deepEqual(container.args.slice(0, 3), ["-js", "-sd", "/data"]);
  assert.equal(container.volumeMounts[0].mountPath, "/data");
  assert.equal(stateful.spec.volumeClaimTemplates[0].metadata.name, container.volumeMounts[0].name);
  assert.ok(nats.some((x) => x.kind === "NetworkPolicy"));
  assert.equal(config.kind, "ConfigMap");
  const conf = yaml.load(config.data["service_conf-v1.0.0.yaml"]);
  assert.equal(conf.general.storage_engine, "oss");
  assert.equal(conf.general.doc_engine, "elasticsearch");
  assert.equal(conf.general.cache_engine, "redis");
  assert.deepEqual(conf.kvrocks, conf.redis);
  assert.equal(conf.general.queue_engine, "nats");
  assert.equal(conf.ingestor.mq_type, "nats");
  assert.equal(conf.nats.host, "ragflow-v100-nats");
  assert.match(conf.kvrocks.host, /:6379$/);
  const nginx = apps.find((x) => x.metadata.name === "ragflow-v100-nginx").data["nginx.conf"];
  assert.match(nginx, /http:\/\/127\.0\.0\.1:9381/);
  assert.match(nginx, /http:\/\/127\.0\.0\.1:9380/);
  assert.doesNotMatch(nginx, /ragflow-server:|location\s+(?:\^~\s+)?\/v1(?:[ /;])/);
});

test("bundled middleware images, clients, credentials and volumes agree", () => {
  const conf = yaml.load(config.data["service_conf-v1.0.0.yaml"]);
  const components = middleware.filter((d) => d.kind === "StatefulSet");
  assert.deepEqual(components.map((d) => d.metadata.name).sort(), [
    "ragflow-v100-es",
    "ragflow-v100-mysql",
    "ragflow-v100-redis",
  ]);
  const expectations = {
    mysql: ["mysql:8.0.40-arm64", conf.mysql.host, conf.mysql.port],
    redis: ["redis:7.4.12-bookworm-arm64", ...conf.redis.host.split(":")],
    es: [
      "elasticsearch:8.11.3-arm64",
      new URL(conf.es.hosts).hostname,
      new URL(conf.es.hosts).port,
    ],
  };
  for (const stateful of components) {
    const pod = stateful.spec.template.spec;
    const c = pod.containers[0];
    const [tag, hostname, port] = expectations[c.name];
    assert.equal(stateful.metadata.name, hostname);
    assert.equal(stateful.spec.serviceName, hostname);
    assert.equal(c.ports[0].containerPort, Number(port));
    assert.equal(pod.nodeSelector["kubernetes.io/arch"], "arm64");
    assert.equal(c.image, "10.224.32.103:32443/maas/" + tag);
    assert.equal(stateful.spec.volumeClaimTemplates[0].metadata.name, c.volumeMounts[0].name);
    const settings = {};
    for (const e of c.env) {
      if (e.valueFrom) {
        const ref = e.valueFrom.configMapKeyRef;
        assert.equal(ref.name, config.metadata.name);
        assert.ok(Object.hasOwn(config.data, ref.key));
        settings[e.name] = config.data[ref.key];
      }
    }
    if (c.name === "mysql") {
      assert.equal(settings.MYSQL_PASSWORD, conf.mysql.password);
      assert.equal(settings.MYSQL_USER, conf.mysql.user);
      assert.equal(settings.MYSQL_DATABASE, conf.mysql.name);
      assert.notEqual(settings.MYSQL_ROOT_PASSWORD, conf.mysql.password);
    } else if (c.name === "redis") {
      assert.equal(settings.REDISCLI_AUTH, conf.redis.password);
      assert.ok(c.args.includes("$(REDISCLI_AUTH)"));
    } else {
      assert.equal(settings.ELASTIC_PASSWORD, conf.es.password);
    }
  }
  assert.equal(conf.general.storage_engine, "oss");
  assert.equal(conf.minio, undefined);
  assert.equal(conf.oss.signature_version, "v4");
  for (const c of apps.find((x) => x.kind === "Deployment").spec.template.spec.containers) {
    if (c.name !== "nginx") assert.equal(c.env.find((e) => e.name === "STORAGE_IMPL").value, "OSS");
  }
});
