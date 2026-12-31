"use client";
import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { bossStatus } from "@/api/career";
import { getStoredAuthSession } from "@/lib/auth-session";
import { assertAccount } from "@/lib/storage/account-drafts";

export const capabilityNames = {
  read: "读取职位",
  open: "发起沟通",
  request: "请求发送附件",
  send: "递交指定附件",
  verify: "查证原操作",
  schedule: "每日后台筛选",
  batch: "按确认清单后台执行",
};
export const attemptStatuses = {
  queued: "等待执行",
  checking: "正在复核",
  started: "调用已开始，待核实",
  unknown: "结果未知，勿重发",
  confirmed: "收到渠道回执",
  skipped: "未执行",
  conflict: "回执冲突，待核实",
};
export const receiptNames = {
  opened: "已开聊",
  requested: "附件请求已受理",
  accepted: "对方同意接收",
  sent: "指定附件已发",
  read: "已读",
  replied: "已回复",
  declined: "对方拒绝",
  failed: "渠道报告失败",
};

export type Capability = API.BossOffer["capabilities"][number];
export type Action = API.BossSelection["action"];
export function controlOf(session: API.BossSession) {
  return { grant_id: session.grant_id, revision: session.revision };
}
export function describeTime(time?: string) {
  return time ? new Date(time).toLocaleString("zh-CN", { hour12: false }) : "暂无";
}
export function localMinute(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function cost(fen: number) {
  return (fen / 100).toFixed(2) + " 元";
}

export type BossClient = ReturnType<typeof useBoss>;
export function useBoss(owner: string) {
  const [data, setData] = useState<API.BossStatus>();
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const operation = useRef(false);
  const stop = useRef(false);
  const refresh = useCallback(async () => {
    if (!owner || operation.current || stop.current) return;
    const version = ++generation.current;
    try {
      assertAccount(owner);
      const status = await bossStatus();
      assertAccount(owner);
      if (version === generation.current) setData(status);
    } catch {
      if (version === generation.current) setError("渠道状态未能更新，请刷新后再确认。");
    }
  }, [owner]);
  const pending = data?.attempts.some((a) => ["checking", "queued", "started"].includes(a.state));
  const active = !!data?.session && !data.session.revoked;
  useEffect(() => {
    if (!owner) return;
    let live = true;
    const load = () => {
      if (live && document.visibilityState === "visible") void refresh();
    };
    queueMicrotask(load);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    const timer = active ? setInterval(load, pending ? 5000 : 30000) : undefined;
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [active, pending, refresh, owner]);

  async function run<T>(fn: () => Promise<T>, receive: (value: T) => void, urgent = false) {
    if (stop.current || (!urgent && operation.current)) return false;
    const lock = urgent ? stop : operation;
    const setRunning = urgent ? setStopping : setBusy;
    lock.current = true;
    setRunning(true);
    const version = ++generation.current;
    setError("");
    try {
      assertAccount(owner);
      const response = await fn();
      assertAccount(owner);
      if (version !== generation.current) return false;
      receive(response);
      return true;
    } catch (e) {
      if (version === generation.current && getStoredAuthSession()?.user.id === owner) {
        const detail: unknown = axios.isAxiosError(e) ? e.response?.data?.detail : undefined;
        setError(
          typeof detail === "string" ? detail : "操作结果未知，请先刷新渠道记录并核查原操作。"
        );
      }
      return false;
    } finally {
      lock.current = false;
      setRunning(false);
    }
  }
  async function update(fn: () => Promise<API.BossStatus>, urgent = false) {
    const ok = await run(fn, setData, urgent);
    if (!ok) await refresh();
    return ok;
  }
  return {
    data,
    busy,
    stopping,
    error,
    run,
    update,
    owner,
    refresh: () => {
      setError("");
      return refresh();
    },
  };
}
