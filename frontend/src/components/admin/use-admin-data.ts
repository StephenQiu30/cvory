"use client";

import { useToast } from "@/components/shared/notifications";
import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { getStoredAuthSession } from "@/lib/auth-session";
import { useAdminId } from "./admin-layout";

type Loader<Q, T> = (query: Q, options: { signal: AbortSignal }) => Promise<T>;
type Result<T> =
  { data: T; error?: never } | { error: true; data?: never } | { data?: never; error?: never };

export function useAdminData<Q, T>(loader: Loader<Q, T>, initial: Q) {
  const [request, setRequest] = useState({ query: initial });
  const [state, setState] = useState<Result<T>>({});
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loader(request.query, { signal })
      .then((data) => {
        if (!signal.aborted) setState({ data });
      })
      .catch(() => {
        if (!signal.aborted) setState({ error: true });
      });
    return () => controller.abort();
  }, [loader, request]);
  function load(query: Q) {
    setState({});
    setRequest({ query });
  }
  return {
    ...state,
    query: request.query,
    pending: !state.data && !state.error,
    load,
    refresh: () => load(request.query),
  };
}

export function useAdminAction<T>(perform: (target: T) => Promise<unknown>, refresh: () => void) {
  const owner = useAdminId();
  const [selection, setSelection] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  function select(target: T | null) {
    toast.dismiss();
    setSelection(target);
  }
  async function confirm() {
    if (!selection || busy || getStoredAuthSession()?.user.id !== owner) return;
    toast.dismiss();
    setBusy(true);
    try {
      await perform(selection);
      if (getStoredAuthSession()?.user.id !== owner) return;
      select(null);
      refresh();
    } catch (cause) {
      if (getStoredAuthSession()?.user.id !== owner) return;
      toast.error(
        "未能完成操作",
        isAxiosError(cause) && cause.response?.status === 409
          ? "数据已更新，请取消并刷新后再确认。"
          : "请检查网络后重试。"
      );
    } finally {
      setBusy(false);
    }
  }
  return {
    selection,
    select,
    dialog: { busy, onConfirm: confirm, onDismiss: () => select(null) },
  };
}
