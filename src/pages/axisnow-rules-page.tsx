import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  CirclePauseIcon,
  CirclePlayIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import { Link } from "react-router-dom";

import { apiDelete, apiGet, apiPatch, apiPost, apiPut, errorMessage } from "@/api/client";
import type {
  AxisNowDomain,
  AxisNowRule,
  AxisNowRuleAutomation,
  AxisNowRuleResolvedAddress,
  AxisNowRuleOptions,
  DataResponse,
  OperationResult,
  PageResponse,
} from "@/api/types";
import { ConfirmAction } from "@/components/confirm-action";
import { CountryFlag } from "@/components/country-flag";
import { DataTable, type DataColumn } from "@/components/data-table";
import { ListPagination } from "@/components/list-pagination";
import { LoadingTable } from "@/components/loading-table";
import { QueryError } from "@/components/query-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AxisNowResourcePicker } from "@/components/axisnow-resource-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldSet,
  FieldLegend,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { isAxisNowRuleSubmitDisabled } from "@/lib/axisnow-rule-form";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";

type PoolType = "all_valid_eips" | "eip_tag" | "eip" | "ip" | "domain";
type Strategy = "random" | "priority_order" | "quality_optimized";

const strategyNames: Record<string, string> = {
  random: "随机",
  priority_order: "顺序",
  quality_optimized: "优选",
};

function addressKey(value: string) {
  return value.trim().toLowerCase().replace(/\.+$/, "");
}

function addressTone(item: AxisNowRuleResolvedAddress, selected: boolean) {
  if (item.status?.toLowerCase() === "unavailable") {
    return "text-destructive";
  }
  if (item.score === undefined && !item.status) return "text-foreground";
  return selected
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-amber-600 dark:text-amber-400";
}

function RulePoolCell({ rule }: { rule: AxisNowRule }) {
  const resolved = new Set(rule.resolvedAddresses.map((item) => addressKey(item.address)));
  const heading = rule.poolAddressCount > 0
    ? `${rule.poolAddressCount} 个地址`
    : rule.poolSummary ?? "—";
  const summary = (
    <div className="flex min-w-32 max-w-64 flex-col gap-1.5">
      <p className="font-medium">{heading}</p>
      {rule.poolGroups.map((group, index) => {
        return (
          <div key={`${group.type}-${index}`} className="flex items-start gap-1.5">
            <Badge variant="secondary">{group.typeName}</Badge>
            {group.type === "eip_tag" && group.items.length ? (
              <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                {group.items.map((item) => <span key={item}>{item}</span>)}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
  if (!rule.poolAddresses.length) return summary;
  return (
    <HoverCard>
      <HoverCardTrigger
        delay={100}
        closeDelay={150}
        render={
          <button
            type="button"
            className="cursor-help text-left"
            aria-label={`查看完整地址池，共 ${rule.poolAddressCount} 个地址`}
          />
        }
      >
        {summary}
      </HoverCardTrigger>
      <HoverCardContent side="right" align="start" className="w-[min(52rem,calc(100vw-2rem))]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <p className="font-medium">完整地址池</p>
            <Badge variant="outline">{rule.poolAddressCount} 个地址</Badge>
          </div>
          <div className="max-h-80 overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>IP 地址</TableHead>
                  <TableHead>提供商 / 线路</TableHead>
                  <TableHead>标签</TableHead>
                  <TableHead className="text-right">评分</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rule.poolAddresses.map((item, index) => (
                  <TableRow key={`${item.address}-${index}`}>
                    <TableCell>
                      <div className={`flex items-center gap-2 font-mono ${addressTone(item, resolved.has(addressKey(item.address)))}`}>
                        <CountryFlag countryCode={item.countryCode} provinceCode={item.provinceCode} />
                        <span>{item.address}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p>{item.providerName || "—"}</p>
                      {item.ispName ? <p className="text-xs text-muted-foreground">{item.ispName}</p> : null}
                    </TableCell>
                    <TableCell>
                      {item.tagNames.length ? (
                        <div className="flex flex-col items-start gap-1">
                          {item.tagNames.map((tag) => <Badge key={tag} variant="secondary">{tag}</Badge>)}
                        </div>
                      ) : "—"}
                    </TableCell>
                    <TableCell className={`text-right font-mono tabular-nums ${addressTone(item, resolved.has(addressKey(item.address)))}`}>
                      {item.score !== undefined ? Number(item.score.toFixed(2)) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {rule.poolTruncated ? (
            <p className="text-xs text-muted-foreground">接口仅返回部分地址，完整数量以上方统计为准。</p>
          ) : null}
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

function RuleStrategyCell({ rule }: { rule: AxisNowRule }) {
  const name = strategyNames[rule.strategy ?? ""] ?? rule.strategy ?? "—";
  return (
    <div className="flex min-w-32 flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {rule.strategyQuantity ? <span>{rule.strategyQuantity}个</span> : null}
        <Badge variant="outline">{name}</Badge>
      </div>
      {rule.strategy === "quality_optimized" && rule.strategyInterval ? (
        <p className="text-xs text-muted-foreground">每 {rule.strategyInterval} 分钟评估</p>
      ) : null}
    </div>
  );
}

function ruleUpdatedAt(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? formatDateTime(value)
    : date.toLocaleString("zh-CN", { hour12: false });
}

function RuleResolvedCell({ rule }: { rule: AxisNowRule }) {
  return (
    <div className="flex min-w-48 flex-col gap-1.5">
      {rule.resolvedAddresses.length ? (
        <div className="flex flex-col gap-0.5">
          {rule.resolvedAddresses.map((item, index) => (
            <div key={`${item.address}-${index}`} className={`flex items-center justify-between gap-5 font-mono text-sm ${addressTone(item, true)}`}>
              <span className="flex items-center gap-2"><CountryFlag countryCode={item.countryCode} provinceCode={item.provinceCode} />{item.address}</span>
              {item.score !== undefined ? (
                <span className="tabular-nums">
                  {Number(item.score.toFixed(2))}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">暂无解析结果</p>
      )}
      <p className="text-xs text-muted-foreground">最后更新时间：{ruleUpdatedAt(rule.resolvedUpdatedAt)}</p>
    </div>
  );
}

function automationStateName(value?: string) {
  return {
    primary: "主地址池",
    tide: "潮汐地址池",
    pending_primary: "正在恢复主地址池",
    pending_tide: "正在切换潮汐地址池",
  }[value ?? ""] ?? value ?? "—";
}

function healthStateName(value?: string) {
  return {
    healthy: "全部正常",
    partial: "部分可用",
    all_failed: "全部失败",
    no_data: "无数据",
    not_configured: "未配置",
  }[value ?? ""] ?? value ?? "—";
}

function probeStatusName(value?: string) {
  return {
    available: "正常",
    unavailable: "不可用",
    pending: "探测中",
    no_data: "无数据",
  }[value?.toLowerCase() ?? ""] ?? value ?? "未知";
}

function probeStatusVariant(value?: string): "default" | "secondary" | "destructive" | "outline" {
  switch (value?.toLowerCase()) {
    case "available": return "secondary";
    case "unavailable": return "destructive";
    default: return "outline";
  }
}

function RuleProbeCell({ rule, options }: { rule: AxisNowRule; options?: AxisNowRuleOptions }) {
  if (!rule.probeTemplateUuid) return <span className="text-muted-foreground">未配置</span>;
  const template = options?.probeTemplates.find((item) => item.uuid === rule.probeTemplateUuid);
  const available = rule.probeStatuses.filter((item) => item.status === "available").length;
  const unavailable = rule.probeStatuses.filter((item) => item.status === "unavailable").length;
  return (
    <div className="flex min-w-32 flex-col items-start gap-1.5">
      <span className="max-w-48 truncate text-sm" title={template?.name ?? rule.probeTemplateUuid}>
        {template?.name ?? "已配置探测模板"}
      </span>
      <Badge variant={rule.probeState === "healthy" ? "secondary" : rule.probeState === "all_failed" ? "destructive" : "outline"}>
        {healthStateName(rule.probeState)}
      </Badge>
      {rule.probeStatuses.length ? (
        <span className="text-xs text-muted-foreground">
          正常 {available} · 不可用 {unavailable} · 共 {rule.probeStatuses.length}
        </span>
      ) : <span className="text-xs text-muted-foreground">尚无探测结果</span>}
    </div>
  );
}

function RuleAutomationCell({ rule }: { rule: AxisNowRule }) {
  const automation = rule.automation;
  if (!automation?.configured) {
    return <span className="text-muted-foreground">未配置</span>;
  }
  if (!automation.tideEnabled && automation.activePool === "primary") return <span className="text-muted-foreground">未启用</span>;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Badge variant="secondary">{automationStateName(automation.activePool)}</Badge>
      {automation.lastError ? <span className="max-w-48 truncate text-xs text-destructive">{automation.lastError}</span> : null}
    </div>
  );
}

export function AxisNowRulesPage({
  accountId,
  domainUuid,
}: { accountId: number; domainUuid: string }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [queryText, setQueryText] = useState("");
  const domain = useQuery({
    queryKey: ["axisnow-domain", accountId, domainUuid],
    queryFn: async () =>
      (
        await apiGet<DataResponse<AxisNowDomain>>(
          `/api/web/v1/axisnow/accounts/${accountId}/domains/${domainUuid}`,
        )
      ).data,
    enabled: accountId > 0 && Boolean(domainUuid),
  });
  const options = useQuery({
    queryKey: ["axisnow-options", accountId, "rule", domainUuid],
    queryFn: async () =>
      (
        await apiGet<DataResponse<AxisNowRuleOptions>>(
          `/api/web/v1/axisnow/accounts/${accountId}/options`,
          { scope: "rule", domainUuid },
        )
      ).data,
    enabled: accountId > 0 && Boolean(domainUuid),
  });
  const rules = useQuery({
    queryKey: ["axisnow-rules", accountId, domainUuid, page, queryText],
    queryFn: () =>
      apiGet<PageResponse<AxisNowRule>>(
        `/api/web/v1/axisnow/accounts/${accountId}/domains/${domainUuid}/rules`,
        { page, pageSize: 20, q: queryText, order: "desc" },
      ),
    enabled: accountId > 0 && Boolean(domainUuid),
  });
  const status = useApiMutation<AxisNowRule, DataResponse<OperationResult>>({
    mutationFn: (rule) =>
      apiPatch(
        `/api/web/v1/axisnow/accounts/${accountId}/domains/${domainUuid}/rules/${rule.uuid}/status`,
        { status: rule.status === "active" ? "paused" : "active" },
      ),
    successMessage: (_, rule) =>
      rule.status === "active" ? "规则已暂停" : "规则已启用",
    invalidate: [["axisnow-rules", accountId, domainUuid]],
  });
  const remove = useApiMutation<AxisNowRule, DataResponse<OperationResult>>({
    mutationFn: (rule) =>
      apiDelete(
        `/api/web/v1/axisnow/accounts/${accountId}/domains/${domainUuid}/rules/${rule.uuid}`,
      ),
    successMessage: "路由规则已删除",
    invalidate: [["axisnow-rules", accountId, domainUuid], ["axisnow-domains"]],
  });
  const columns: DataColumn<AxisNowRule>[] = [
    {
      key: "line",
      label: "线路",
      render: (rule) => (
        <div className="min-w-20">
          <p className="font-medium">{rule.geoIspName}</p>
        </div>
      ),
    },
    { key: "pool", label: "地址池", render: (rule) => <RulePoolCell rule={rule} /> },
    {
      key: "strategy",
      label: "选取策略",
      render: (rule) => <RuleStrategyCell rule={rule} />,
    },
    {
      key: "resolved",
      label: "解析地址 / 最后更新时间",
      render: (rule) => <RuleResolvedCell rule={rule} />,
    },
    {
      key: "probe",
      label: "探测状态",
      render: (rule) => <RuleProbeCell rule={rule} options={options.data} />,
    },
    {
      key: "automation",
      label: "潮汐调度",
      render: (rule) => <RuleAutomationCell rule={rule} />,
    },
    {
      key: "status",
      label: "生效状态",
      render: (rule) => (
        <div className="flex flex-wrap gap-1.5">
          {rule.autoPauseOnEmpty ? <Badge variant="outline">自动暂停</Badge> : null}
          <Badge variant={rule.status === "active" ? "default" : "secondary"}>
            {rule.status === "active" ? "启用" : "暂停"}
          </Badge>
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      className: "w-12",
      render: (rule) => (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`管理 ${rule.geoIspName}`}
              />
            }
          >
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <RuleDialog
                trigger={
                  <DropdownMenuItem closeOnClick={false} disabled={!domain.data || !options.data}>
                    <PencilIcon />
                    编辑
                  </DropdownMenuItem>
                }
                accountId={accountId}
                domain={domain.data}
                options={options.data}
                rule={rule}
              />
              <DropdownMenuItem
                disabled={status.isPending}
                onClick={() => status.mutate(rule)}
              >
                {rule.status === "active" ? (
                  <CirclePauseIcon />
                ) : (
                  <CirclePlayIcon />
                )}
                {rule.status === "active" ? "暂停" : "启用"}
              </DropdownMenuItem>
              <ConfirmAction
                trigger={
                  <DropdownMenuItem variant="destructive" closeOnClick={false}>
                    <Trash2Icon />
                    删除
                  </DropdownMenuItem>
                }
                title="删除路由规则？"
                description={rule.geoIspName}
                destructive
                pending={remove.isPending}
                onConfirm={() => remove.mutate(rule)}
              />
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  if (!accountId || !domainUuid)
    return (
      <QueryError
        error={new Error("AxisNow 路由参数无效")}
        retry={() => undefined}
      />
    );
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <form
            className="grid min-w-0 gap-2 @min-[32rem]/page:grid-cols-3 @min-[32rem]/page:[&>:first-child]:col-span-2 @min-[47rem]/page:[&>:first-child]:col-auto @min-[47rem]/page:grid-cols-[auto_minmax(16rem,1fr)_auto_auto_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setQueryText(search.trim());
            }}
          >
            <Button
              type="button"
              variant="outline"
              nativeButton={false}
              render={<Link to="/axisnow" />}
            >
              <ArrowLeftIcon data-icon="inline-start" />
              返回路由调度
            </Button>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="搜索线路、解析地址或地址池"
              />
            </div>
            <Button type="submit">
              <SearchIcon data-icon="inline-start" />
              搜索
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={rules.isFetching || options.isFetching}
              onClick={() => {
                void rules.refetch();
                void options.refetch();
              }}
            >
              <RefreshCwIcon data-icon="inline-start" />
              刷新
            </Button>
            <RuleDialog
              trigger={
                <Button type="button" disabled={!domain.data || !options.data}>
                  <PlusIcon data-icon="inline-start" />
                  添加规则
                </Button>
              }
              accountId={accountId}
              domain={domain.data}
              options={options.data}
            />
          </form>
          {domain.isError ? (
            <QueryError
              error={domain.error}
              retry={() => void domain.refetch()}
            />
          ) : null}
          {options.isError ? (
            <QueryError
              error={options.error}
              retry={() => void options.refetch()}
            />
          ) : null}
          {rules.isError ? (
            <QueryError
              error={rules.error}
              retry={() => void rules.refetch()}
            />
          ) : rules.isPending ? (
            <LoadingTable />
          ) : (
            <DataTable
              rows={rules.data.data}
              columns={columns}
              rowKey={(rule) => rule.uuid}
              emptyTitle="暂无路由规则"
            />
          )}
          {rules.data ? (
            <ListPagination meta={rules.data.meta} onPageChange={setPage} />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function formatPoolText(pool?: Record<string, unknown>) {
  return pool ? JSON.stringify(pool, null, 2) : "";
}

function parsePoolText(value: string): Record<string, unknown> | null {
  if (!value.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function automationPoolIsValid(
  pool: Record<string, unknown> | null,
  recordType: AxisNowDomain["recordType"] | undefined,
) {
  if (!pool || !recordType) return false;
  if (pool.mode === "all_valid_eips") return recordType === "A";
  if (pool.mode !== "customize" || !Array.isArray(pool.groups) || !pool.groups.length)
    return false;
  return pool.groups.every((value) => {
    const group = recordValue(value);
    const type = String(group.type ?? "");
    if (recordType === "CNAME")
      return type === "domain" && stringArray(group.domains).length > 0;
    if (type === "eip") return stringArray(group.eip_uuids).length > 0;
    if (type === "eip_tag") return stringArray(group.tag_uuids).length > 0;
    if (type === "ip") return stringArray(group.ips).length > 0;
    return false;
  });
}

function simpleAutomationPool(type: PoolType, values: string[]) {
  if (type === "all_valid_eips") return { mode: "all_valid_eips" };
  const field = {
    eip: "eip_uuids",
    eip_tag: "tag_uuids",
    ip: "ips",
    domain: "domains",
  }[type];
  return {
    mode: "customize",
    groups: [{ type, [field]: values }],
  };
}

function poolTypeName(type: string) {
  return {
    all_valid_eips: "全部有效 EIP",
    eip_tag: "EIP 标签",
    eip: "指定 EIP",
    ip: "自定义 IP",
    domain: "CNAME 候选域名",
  }[type] ?? "地址组";
}

function poolGroupItems(group: Record<string, unknown>, options?: AxisNowRuleOptions) {
  const type = String(group.type ?? "");
  const values = stringArray(group.eip_uuids ?? group.tag_uuids ?? group.ips ?? group.domains);
  if (type === "eip" || type === "eip_tag") {
    const source = type === "eip" ? options?.eips : options?.tags;
    return values.map((value) => source?.find((item) => item.uuid === value)?.name ?? value);
  }
  return values;
}

function PoolSummary({ pool, options }: { pool?: Record<string, unknown> | null; options?: AxisNowRuleOptions }) {
  if (!pool) return <p className="text-sm text-muted-foreground">未配置地址池</p>;
  if (pool.mode === "all_valid_eips") {
    return (
      <div className="rounded-md border bg-muted/30 p-3 text-sm">
        <Badge variant="secondary">全部有效 EIP</Badge>
        <p className="mt-2 text-muted-foreground">由 AxisNow 自动使用当前账户中所有有效 EIP。</p>
      </div>
    );
  }
  const groups = Array.isArray(pool.groups) ? pool.groups.map(recordValue) : [];
  if (!groups.length) return <p className="text-sm text-muted-foreground">未配置地址组</p>;
  return (
    <div className="flex flex-col gap-2 rounded-md border bg-muted/30 p-3">
      {groups.map((group, index) => {
        const type = String(group.type ?? "");
        const items = poolGroupItems(group, options);
        return (
          <div key={`${type}-${index}`} className="flex flex-col gap-1.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">地址组 {index + 1} · {poolTypeName(type)}</Badge>
              <span className="text-xs text-muted-foreground">{items.length} 项</span>
            </div>
            {items.length ? (
              <div className="flex flex-wrap gap-1.5">
                {items.map((item) => <Badge key={item} variant="outline">{item}</Badge>)}
              </div>
            ) : <span className="text-xs text-muted-foreground">暂无条目</span>}
          </div>
        );
      })}
      {groups.length > 1 ? (
        <p className="text-xs text-muted-foreground">这套地址池包含多个地址组，页面会保留原有组合。</p>
      ) : null}
    </div>
  );
}

function ProbeStatusSummary({ statuses }: { statuses: AxisNowRuleAutomation["probeStatuses"] }) {
  if (!statuses.length) return <p className="text-sm text-muted-foreground">尚无探测结果。</p>;
  return (
    <div className="flex flex-col gap-2 rounded-md border bg-muted/30 p-3">
      <div className="flex flex-wrap gap-2">
        {statuses.map((item) => (
          <Badge key={item.address} variant={probeStatusVariant(item.status)}>
            {item.address} · {probeStatusName(item.status)}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function AutomationPoolEditor({
  idPrefix,
  label,
  recordType,
  options,
  value,
  invalid,
  onChange,
}: {
  idPrefix: string;
  label: string;
  recordType?: AxisNowDomain["recordType"];
  options?: AxisNowRuleOptions;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const pool = parsePoolText(value);
  const groups = pool && Array.isArray(pool.groups)
    ? pool.groups.map(recordValue)
    : [];
  const group = groups[0] ?? {};
  const rawType = pool?.mode === "all_valid_eips"
    ? "all_valid_eips"
    : String(group.type ?? "");
  const allowedTypes: PoolType[] = recordType === "CNAME"
    ? ["domain"]
    : ["all_valid_eips", "eip_tag", "eip", "ip"];
  const poolType = allowedTypes.includes(rawType as PoolType)
    ? rawType as PoolType
    : "";
  const selectedValues = new Set(
    stringArray(group.eip_uuids ?? group.tag_uuids),
  );
  const textValues = stringArray(group.ips ?? group.domains).join("\n");
  const selectable = poolType === "eip"
    ? (options?.eips ?? [])
    : poolType === "eip_tag"
      ? (options?.tags ?? [])
      : [];
  const updateSimple = (type: PoolType, values: string[]) =>
    onChange(formatPoolText(simpleAutomationPool(type, values)));

  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={idPrefix}>{label}</FieldLabel>
      <Select
        items={recordType === "CNAME"
          ? [{ value: "domain", label: "CNAME 候选域名" }]
          : [
              { value: "all_valid_eips", label: "全部有效 EIP" },
              { value: "eip_tag", label: "EIP 标签" },
              { value: "eip", label: "指定 EIP" },
              { value: "ip", label: "自定义 IP" },
            ]}
        value={poolType}
        onValueChange={(nextValue) => {
          if (!nextValue) return;
          updateSimple(nextValue as PoolType, []);
        }}
      >
        <SelectTrigger id={idPrefix} className="w-full" aria-invalid={invalid || undefined}>
          <SelectValue placeholder="请选择预留地址池类型" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {recordType === "CNAME" ? (
              <SelectItem value="domain">CNAME 候选域名</SelectItem>
            ) : (
              <>
                <SelectItem value="all_valid_eips">全部有效 EIP</SelectItem>
                <SelectItem value="eip_tag">EIP 标签</SelectItem>
                <SelectItem value="eip">指定 EIP</SelectItem>
                <SelectItem value="ip">自定义 IP</SelectItem>
              </>
            )}
          </SelectGroup>
        </SelectContent>
      </Select>
      {poolType === "eip" || poolType === "eip_tag" ? (
        <AxisNowResourcePicker
          label={poolType === "eip" ? "潮汐 EIP" : "潮汐 EIP 标签"}
          options={selectable} selected={selectedValues} invalid={invalid}
          onChange={(values) => updateSimple(poolType, values)}
        />
      ) : null}
      {poolType === "ip" || poolType === "domain" ? (
        <Textarea
          id={`${idPrefix}-values`}
          rows={4}
          value={textValues}
          onChange={(event) => updateSimple(
            poolType,
            event.target.value
              .split(/[\r\n,;\s]+/)
              .map((item) => item.trim())
              .filter(Boolean),
          )}
          placeholder={poolType === "domain" ? "每行一个候选域名" : "每行一个 IP"}
        />
      ) : null}
      {groups.length > 1 ? <PoolSummary pool={pool} options={options} /> : null}
      <FieldDescription>
        先在 dnsmgr 中预留这套地址池；已有多地址组会按原组合保留。
      </FieldDescription>
    </Field>
  );
}

function unixDateTime(value: number) {
  if (!value) return "—";
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("zh-CN", { hour12: false });
}


function recordValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function RuleDialog({
  trigger,
  accountId,
  domain,
  options,
  rule,
}: {
  trigger: React.ReactElement;
  accountId: number;
  domain?: AxisNowDomain;
  options?: AxisNowRuleOptions;
  rule?: AxisNowRule;
}) {
  const [open, setOpen] = useState(false);
  const detail = useQuery({
    queryKey: ["axisnow-rule", accountId, domain?.uuid, rule?.uuid],
    queryFn: async () =>
      (
        await apiGet<DataResponse<AxisNowRule>>(
          `/api/web/v1/axisnow/accounts/${accountId}/domains/${domain?.uuid}/rules/${rule?.uuid}`,
        )
      ).data,
    enabled: open && Boolean(rule && domain),
    refetchOnWindowFocus: false,
  });
  const automation = useQuery({
    queryKey: ["axisnow-rule-automation", accountId, rule?.uuid],
    queryFn: async () => (
      await apiGet<DataResponse<AxisNowRuleAutomation>>(
        `/api/web/v1/axisnow/accounts/${accountId}/domains/${domain?.uuid}/rules/${rule?.uuid}/automation`,
      )
    ).data,
    enabled: open && Boolean(rule && domain),
    refetchOnWindowFocus: false,
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{rule ? "编辑路由规则" : "新增路由规则"}</DialogTitle>
          <DialogDescription>{domain?.domain ?? "正在加载域名…"}{domain?.recordType ? " · " + domain.recordType : ""}</DialogDescription>
        </DialogHeader>
        {detail.isError ? <QueryError error={detail.error} retry={() => void detail.refetch()} />
          : automation.isError ? <QueryError error={automation.error} retry={() => void automation.refetch()} />
          : !domain || !options || (rule && (!detail.data || !automation.data)) ? <LoadingTable rows={3} />
          : open ? <RuleEditor accountId={accountId} domain={domain} options={options} rule={detail.data} automation={automation.data} close={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RuleEditor({ accountId, domain, options, rule, automation, close }: {
  accountId: number;
  domain: AxisNowDomain;
  options: AxisNowRuleOptions;
  rule?: AxisNowRule;
  automation?: AxisNowRuleAutomation;
  close: () => void;
}) {
  // Snapshot once per opening: a background refetch must not replace an in-progress edit.
  const conf = recordValue(rule?.action?.conf);
  const pool = recordValue(conf.address_pool);
  const groups = Array.isArray(pool.groups) ? pool.groups.map(recordValue) : [];
  const group = groups[0] ?? {};
  const response = recordValue(conf.response_strategy);
  const initialType = domain.recordType === "CNAME" ? "domain" : "all_valid_eips";
  const [geoIsp, setGeoIsp] = useState(rule?.geoIsp || "default");
  const [description, setDescription] = useState(rule?.description ?? "");
  const [status, setStatus] = useState(rule?.status ?? "active");
  const [autoPauseOnEmpty, setAutoPauseOnEmpty] = useState(rule?.autoPauseOnEmpty ?? false);
  const [poolType, setPoolType] = useState<PoolType>(pool.mode === "all_valid_eips" ? "all_valid_eips" : (group.type as PoolType ?? initialType));
  const [poolValues, setPoolValues] = useState(() => new Set(stringArray(group.eip_uuids ?? group.tag_uuids)));
  const [poolText, setPoolText] = useState(() => stringArray(group.ips ?? group.domains).join("\n"));
  const [advancedPool, setAdvancedPool] = useState(() => groups.length > 1 ? JSON.stringify(pool) : "");
  const [strategy, setStrategy] = useState<Strategy>((response.election_strategy as Strategy) ?? "random");
  const [quantity, setQuantity] = useState(Number(response.ip_quantity ?? response.addr_quantity ?? 1));
  const [triggerInterval, setTriggerInterval] = useState<5 | 10>(Number(response.trigger_interval) === 10 ? 10 : 5);
  const [ttl, setTtl] = useState(Number(recordValue(conf.ttl_conf).ttl ?? 0));
  const [probeUuid, setProbeUuid] = useState(stringArray(conf.edge_probe_template_uuid)[0] ?? "");
  const [tideEnabled, setTideEnabled] = useState(automation?.tideEnabled ?? false);
  const [tideStart, setTideStart] = useState(automation?.tideStart || "09:00");
  const [tideEnd, setTideEnd] = useState(automation?.tideEnd || "18:00");
  const [tidePool, setTidePool] = useState(() => formatPoolText(automation?.tidePool));
  const [automationDirty, setAutomationDirty] = useState(false);
  const selectablePool =
    poolType === "eip"
      ? (options.eips ?? [])
      : poolType === "eip_tag"
        ? (options.tags ?? [])
        : [];
  const fixedQuantity =
    domain.recordType === "CNAME" &&
    ["cloudflare", "aws-route53", "cloudns"].includes(
      domain.providerType ?? "",
    );
  const poolValueList =
    poolType === "eip" || poolType === "eip_tag"
      ? Array.from(poolValues)
      : poolText
          .split(/[\r\n,;]+/)
          .map((item) => item.trim())
          .filter(Boolean);
  const canSubmit = Boolean(
    domain &&
      geoIsp &&
      (advancedPool.trim() ||
        poolType === "all_valid_eips" ||
        poolValueList.length),
  );
  const tideParsed = parsePoolText(tidePool);
  const tidePoolInvalid = tideEnabled && !automationPoolIsValid(tideParsed, domain.recordType);
  const tideTimeInvalid = tideEnabled && (!tideStart || !tideEnd || tideStart === tideEnd);
  const automationHasError = tidePoolInvalid || tideTimeInvalid;
  const shouldSaveAutomation = Boolean(rule && automationDirty && (tideEnabled || automation?.tideEnabled));
  const client = useQueryClient();
  const listKey = ["axisnow-rules", accountId, domain.uuid];
  const save = useApiMutation<Record<string, unknown>>({
    mutationFn: async (body) => {
      const path = `/api/web/v1/axisnow/accounts/${accountId}/domains/${domain.uuid}/rules`;
      if (!rule) return apiPost(path, body);
      const result = await apiPut(path + "/" + rule.uuid, body);
      if (shouldSaveAutomation) {
        try {
          await apiPut(path + "/" + rule.uuid + "/automation", { tideEnabled, tideStart, tideEnd, tidePool: tideParsed });
        } catch (error) {
          void client.invalidateQueries({ queryKey: listKey });
          throw new Error("路由规则已保存，潮汐调度未保存：" + errorMessage(error));
        }
      }
      return result;
    },
    successMessage: rule ? "路由规则已更新" : "路由规则已添加",
    invalidate: [listKey, ["axisnow-domains"], ["axisnow-rule", accountId, domain.uuid, rule?.uuid], ["axisnow-rule-automation", accountId, rule?.uuid]],
  });
  const submitDisabled = isAxisNowRuleSubmitDisabled({
    editing: Boolean(rule),
    saving: save.isPending,
    canSubmit,
    automationPending: false,
    automationLoaded: Boolean(automation),
    automationHasError,
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (submitDisabled) return;
        save.mutate(
          {
            geoIsp,
            description: description || null,
            status,
            autoPauseOnEmpty,
            poolType,
            poolValues: poolValueList,
            advancedPool: advancedPool || null,
            electionStrategy: strategy,
            quantity: fixedQuantity ? 1 : quantity,
            triggerInterval,
            ttl,
            edgeProbeTemplateUuid: probeUuid || null,
          },
          { onSuccess: close },
        );
      }}
    >
      <div className="pb-5">
        <FieldGroup>
          <FieldGroup className="grid items-start gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="axisnow-line">线路</FieldLabel>
              <Select
                items={(options.geoIspOptions ?? []).map((item) => ({
                  value: item.value,
                  label: item.name,
                  disabled: item.disabled,
                }))}
                value={geoIsp}
                onValueChange={(value) => setGeoIsp(value ?? "default")}
              >
                <SelectTrigger id="axisnow-line" className="w-full">
                  <SelectValue placeholder="请选择线路" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(options.geoIspOptions ?? []).map((item) => (
                      <SelectItem
                        key={item.value}
                        value={item.value}
                        disabled={item.disabled}
                      >
                        {"　".repeat(item.depth)}
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="axisnow-rule-description">说明</FieldLabel>
              <Input id="axisnow-rule-description" value={description} placeholder="选填" maxLength={255} onChange={(event) => setDescription(event.target.value)} />
            </Field>
          </FieldGroup>
          <Field>
            <FieldLabel htmlFor="axisnow-pool">地址池</FieldLabel>
            <Select
              items={
                domain.recordType === "CNAME"
                  ? [{ value: "domain", label: "CNAME 候选域名" }]
                  : [
                      { value: "all_valid_eips", label: "全部有效 EIP" },
                      { value: "eip_tag", label: "EIP 标签" },
                      { value: "eip", label: "指定 EIP" },
                      { value: "ip", label: "自定义 IP" },
                    ]
              }
              value={poolType}
              onValueChange={(value) => {
                const next = (value ?? "all_valid_eips") as PoolType;
                setPoolType(next);
                setPoolValues(new Set());
                setPoolText("");
                setAdvancedPool("");
                if (
                  strategy === "priority_order" &&
                  next === "all_valid_eips"
                )
                  setStrategy("random");
              }}
            >
              <SelectTrigger id="axisnow-pool" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {domain.recordType === "CNAME" ? (
                    <SelectItem value="domain">CNAME 候选域名</SelectItem>
                  ) : (
                    <>
                      <SelectItem value="all_valid_eips">
                        全部有效 EIP
                      </SelectItem>
                      <SelectItem value="eip_tag">EIP 标签</SelectItem>
                      <SelectItem value="eip">指定 EIP</SelectItem>
                      <SelectItem value="ip">自定义 IP</SelectItem>
                    </>
                  )}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          {poolType === "eip" || poolType === "eip_tag" ? (
            <Field>
              <FieldTitle>
                {poolType === "eip" ? "选择 EIP" : "选择 EIP 标签"}
              </FieldTitle>
              <AxisNowResourcePicker
                label={poolType === "eip" ? "选择 EIP" : "选择 EIP 标签"}
                options={selectablePool} selected={poolValues}
                onChange={(values) => { setPoolValues(new Set(values)); setAdvancedPool(""); }}
              />
            </Field>
          ) : null}
          {poolType === "ip" || poolType === "domain" ? (
            <Field>
              <FieldLabel htmlFor="axisnow-rule-pool-text">
                {poolType === "domain" ? "CNAME 候选域名" : "自定义 IP"}
              </FieldLabel>
              <Textarea
                id="axisnow-rule-pool-text"
                rows={5}
                value={poolText}
                onChange={(event) => {
                  setPoolText(event.target.value);
                  setAdvancedPool("");
                }}
                placeholder="每行一个"
              />
            </Field>
          ) : null}
          {advancedPool.trim() ? (
            <Field>
              <FieldLabel>现有多地址组</FieldLabel>
              <PoolSummary pool={parsePoolText(advancedPool)} options={options} />
              <FieldDescription>
                这是当前规则已经保存的多个地址组；本页面会保留原组合。需要重新组合时，请选择上方的单组地址池重新配置。
              </FieldDescription>
            </Field>
          ) : null}
          <Separator />
          <FieldGroup className="grid items-start gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="axisnow-strategy">选取策略</FieldLabel>
              <Select
                items={[
                  { value: "random", label: "随机" },
                  {
                    value: "priority_order",
                    label: "顺序",
                  },
                  { value: "quality_optimized", label: "优选" },
                ]}
                value={strategy}
                onValueChange={(value) =>
                  setStrategy((value ?? "random") as Strategy)
                }
              >
                <SelectTrigger id="axisnow-strategy" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="random">随机</SelectItem>
                    <SelectItem
                      value="priority_order"
                      disabled={poolType === "all_valid_eips"}
                    >
                      顺序
                    </SelectItem>
                    <SelectItem value="quality_optimized">优选</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="axisnow-rule-quantity">
                返回地址数量
              </FieldLabel>
              <Input
                id="axisnow-rule-quantity"
                type="number"
                min={1}
                max={10}
                value={fixedQuantity ? 1 : quantity}
                disabled={fixedQuantity}
                onChange={(event) =>
                  setQuantity(Number(event.target.value))
                }
              />
            </Field>
            {strategy === "quality_optimized" ? (
              <Field>
                <FieldLabel htmlFor="axisnow-interval">评估周期</FieldLabel>
                <Select
                  items={[
                    { value: "5", label: "5 分钟" },
                    { value: "10", label: "10 分钟" },
                  ]}
                  value={String(triggerInterval)}
                  onValueChange={(value) =>
                    setTriggerInterval(value === "10" ? 10 : 5)
                  }
                >
                  <SelectTrigger id="axisnow-interval" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="5">5 分钟</SelectItem>
                      <SelectItem value="10">10 分钟</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
            <Field>
              <FieldLabel htmlFor="axisnow-rule-ttl">TTL（秒）</FieldLabel>
              <Input
                id="axisnow-rule-ttl"
                type="number"
                min={0}
                max={2592000}
                value={ttl}
                onChange={(event) => setTtl(Number(event.target.value))}
              />
              <FieldDescription>
                填 0 使用 DNS 套餐默认值。
              </FieldDescription>
            </Field>
            <Field className={cn(strategy === "quality_optimized" && "sm:col-span-2")}>
              <FieldLabel htmlFor="axisnow-probe">地址监控模板</FieldLabel>
              <Select
                items={[
                  { value: "none", label: "不监控" },
                  ...(options.probeTemplates ?? []).map((item) => ({
                    value: item.uuid,
                    label: item.name,
                  })),
                ]}
                value={probeUuid || "none"}
                onValueChange={(value) =>
                  setProbeUuid(value === "none" ? "" : (value ?? ""))
                }
              >
                <SelectTrigger id="axisnow-probe" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="none">不监控</SelectItem>
                    {(options.probeTemplates ?? []).map((item) => (
                      <SelectItem key={item.uuid} value={item.uuid}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <FieldSet>
            <FieldLegend className="sr-only">规则状态</FieldLegend>
            <FieldGroup className="grid items-start gap-4 sm:grid-cols-2">
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="axisnow-rule-auto-pause">自动暂停</FieldLabel>
                  <FieldDescription>地址池无可用资源时暂停规则。</FieldDescription>
                </FieldContent>
                <Switch id="axisnow-rule-auto-pause" checked={autoPauseOnEmpty} onCheckedChange={setAutoPauseOnEmpty} />
              </Field>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="axisnow-rule-active">启用规则</FieldLabel>
                  <FieldDescription>关闭后该线路不参与解析。</FieldDescription>
                </FieldContent>
                <Switch id="axisnow-rule-active" checked={status === "active"} onCheckedChange={(enabled) => setStatus(enabled ? "active" : "paused")} />
              </Field>
            </FieldGroup>
          </FieldSet>
        </FieldGroup>
        {rule ? (
          <div className="mt-5 flex flex-col gap-4">
            <Separator />
            {automation?.lastError ? (
              <Alert variant="destructive"><AlertTitle>潮汐调度异常</AlertTitle><AlertDescription>{automation.lastError}</AlertDescription></Alert>
            ) : null}
            {automation?.hasProbeTemplate && automation.probeTemplateUuid === probeUuid ? (
              <Field>
                <FieldLabel>地址监控探测</FieldLabel>
                <FieldDescription>
                  {options.probeTemplates.find((item) => item.uuid === automation?.probeTemplateUuid)?.name ?? "已配置地址监控模板"}
                  {` · ${healthStateName(automation.probeState)}`}
                </FieldDescription>
                <ProbeStatusSummary statuses={automation.probeStatuses} />
              </Field>
            ) : null}
            {automation?.activePool === "tide" ? (
              <Field>
                <FieldTitle>主地址池</FieldTitle>
                <PoolSummary pool={automation.primaryPool} options={options} />
                <FieldDescription>当前处于潮汐时段，正在使用潮汐地址池。</FieldDescription>
              </Field>
            ) : null}
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>启用潮汐调度</FieldTitle>
                <FieldDescription>在指定时间段使用潮汐地址池，支持跨午夜。{automation?.lastSwitchAt ? ` 最近切换：${unixDateTime(automation.lastSwitchAt)}` : ""}</FieldDescription>
              </FieldContent>
              <Switch aria-label="启用潮汐调度" checked={tideEnabled} onCheckedChange={(value) => { setTideEnabled(value); setAutomationDirty(true); }} />
            </Field>
            {tideEnabled ? (
              <>
                <FieldGroup className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor={`axisnow-tide-start-${rule.uuid}`}>开始时间</FieldLabel>
                    <Input id={`axisnow-tide-start-${rule.uuid}`} aria-invalid={tideTimeInvalid} required type="time" value={tideStart} onChange={(event) => { setTideStart(event.target.value); setAutomationDirty(true); }} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`axisnow-tide-end-${rule.uuid}`}>结束时间</FieldLabel>
                    <Input id={`axisnow-tide-end-${rule.uuid}`} aria-invalid={tideTimeInvalid} required type="time" value={tideEnd} onChange={(event) => { setTideEnd(event.target.value); setAutomationDirty(true); }} />
                  </Field>
                </FieldGroup>
                {tideTimeInvalid ? <p role="alert" className="text-sm text-destructive">请选择不同的开始和结束时间。</p> : null}
                <AutomationPoolEditor
                  idPrefix={`axisnow-tide-pool-${rule.uuid}`}
                  label="潮汐地址池"
                  recordType={domain.recordType}
                  options={options}
                  value={tidePool}
                  invalid={tidePoolInvalid}
                  onChange={(value) => { setTidePool(value); setAutomationDirty(true); }}
                />
                {tidePoolInvalid ? <p className="text-sm text-destructive">请配置有效且非空的潮汐地址池。</p> : null}
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={save.isPending}
          onClick={close}
        >
          取消
        </Button>
        <Button type="submit" disabled={submitDisabled}>
          {save.isPending ? <Spinner data-icon="inline-start" /> : null}保存
        </Button>
      </DialogFooter>
    </form>
  );
}
