import React, { useState, useRef } from "react";
import { View, Text, TextInput, Pressable, Alert } from "react-native";
import { useBackend } from "../lib/BackendContext";
import { colors } from "../theme";
type Ledger = {
  cash: number;
  bank: number;
  pending: number;
  shows: number;
  online: number;
  history: Array<{
    id: string;
    action: string;
    amount: number;
    ref: string;
    details?: { difference?: number };
  }>;
};
const money = (n: number) => "$" + n.toFixed(2);
export default function MerchFunds() {
  const { client } = useBackend();
  const [data, set] = useState<Ledger | null>(null),
    [action, choose] = useState(""),
    [amount, change] = useState(""),
    [ref, note] = useState(""),
    [message, say] = useState("");
  const lock = useRef(false);
  async function load(save = false) {
    if (!client || lock.current) return;
    lock.current = true;
    say("Working…");
    try {
      const r = await client.rpc("merch_account", {
        p: save ? { action, amount, ref } : {},
      });
      if (r.error) throw r.error;
      const next = r.data as Ledger;
      set(next);
      const diff = next.history[0]?.details?.difference;
      say(
        save
          ? "Saved" +
              (action === "Count cash" && diff != null
                ? " · Difference " + money(diff)
                : "")
          : "",
      );
      if (save) {
        change("");
        note("");
        choose("");
      }
    } catch (e: any) {
      say(
        e?.code === "23505"
          ? "Already recorded. Check Hub."
          : e?.message || "Check connection and retry.",
      );
    } finally {
      lock.current = false;
    }
  }
  const button = (title: string, press: () => void) => (
    <Pressable
      key={title}
      onPress={press}
      accessibilityRole="button"
      style={{
        padding: 14,
        borderRadius: 12,
        backgroundColor: colors.surfaceRaised,
      }}
    >
      <Text style={{ fontWeight: "800", color: colors.amber }}>{title}</Text>
    </Pressable>
  );
  const field = {
    color: colors.text,
    padding: 12,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 10,
  };
  return (
    <View style={{ gap: 8 }}>
      {button(
        data ? "Close Merch account" : "Black Label Merch · Money & cash",
        () => {
          if (data) {
            set(null);
            say("");
          } else void load();
        },
      )}
      {data && (
        <>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 24 }}>
            {money(data.cash + data.bank)} available
          </Text>
          <Text style={{ color: colors.text }}>
            Cash {money(data.cash)} · Bank {money(data.bank)} · Pending{" "}
            {money(data.pending)}
          </Text>
          <Text style={{ color: colors.soft }}>
            Shows {money(data.shows)} · Online {money(data.online)}
          </Text>
          <Text style={{ color: colors.soft }}>
            Booth cash is automatic. Record online and show card sales in Hub.
          </Text>
          {!action ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {[
                "Count cash",
                "Cash expense",
                "Bank expense",
                "Deposit cash",
                "Get change",
              ].map((k) =>
                button(k, () => {
                  choose(k);
                  say("");
                }),
              )}
              {button("Refresh", () => void load())}
            </View>
          ) : (
            <>
              <Text style={{ color: colors.text }}>
                {action === "Count cash"
                  ? "Count all Merch cash including change"
                  : action}
              </Text>
              <TextInput
                style={field}
                keyboardType="decimal-pad"
                placeholder="Dollars and cents"
                placeholderTextColor={colors.soft}
                value={amount}
                onChangeText={change}
              />
              <TextInput
                style={field}
                placeholder="Unique reference and purpose"
                placeholderTextColor={colors.soft}
                value={ref}
                onChangeText={note}
              />
              {button("Review", () =>
                Alert.alert(action, "$" + amount + " · " + ref, [
                  { text: "Cancel" },
                  { text: "Save", onPress: () => void load(true) },
                ]),
              )}
              {button("Cancel", () => {
                choose("");
                note("");
                change("");
              })}
            </>
          )}
          {data.history.slice(0, 3).map((h) => (
            <Text key={h.id} style={{ color: colors.soft }}>
              {h.action} · {money(h.amount)} · {h.ref}
            </Text>
          ))}
        </>
      )}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
          {message}
        </Text>
      )}
    </View>
  );
}
