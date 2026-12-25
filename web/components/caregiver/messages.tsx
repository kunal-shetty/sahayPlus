"use client";

/**
 * @file messages.tsx
 * @description The message thread with the care receiver. Messages from other
 * caregivers in the same circle carry their name. Opening it marks everything
 * as read.
 */

import { useEffect, useRef, useState } from "react";
import { Check, CheckCheck, Send } from "lucide-react";
import { useSahay } from "@/lib/sahay-context";
import { cn, toLocalDateString } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { field, PageHeader, pageWidth, primaryButton } from "@/components/caregiver/ui";

function MessagesSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading messages">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className={cn("flex", i % 2 === 0 ? "justify-end" : "justify-start")}>
          <Skeleton className={cn("h-16 rounded-xl", i % 3 === 0 ? "w-64" : "w-44")} />
        </div>
      ))}
    </div>
  );
}

function formatDay(iso: string) {
  const day = toLocalDateString(iso);
  if (day === toLocalDateString()) return "Today";
  if (day === toLocalDateString(Date.now() - 24 * 60 * 60 * 1000)) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-IN", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function Messages({ onClose }: { onClose: () => void }) {
  const { data, isDataLoading, sendMessage, markMessageRead } = useSahay();
  const [newMessage, setNewMessage] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const messages = data.messages;
  const receiverName = data.careReceiver?.name || "your care receiver";

  useEffect(() => {
    // Anything someone else sent: the receiver, or another caregiver.
    messages
      .filter((m) => !m.isRead && (m.from === "careReceiver" || !!m.senderName))
      .forEach((m) => markMessageRead(m.id));
  }, [messages, markMessageRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, isDataLoading]);

  const handleSend = () => {
    const text = newMessage.trim();
    if (!text) return;
    sendMessage(text, false);
    setNewMessage("");
    inputRef.current?.focus();
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border py-4">
        <div className={cn(pageWidth, "px-6 lg:px-8")}>
          <PageHeader
            title="Messages"
            description={`Conversation with ${receiverName}`}
            onBack={onClose}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-6">
        <div className={cn(pageWidth, "px-6 lg:px-8")}>
          {isDataLoading ? (
            <MessagesSkeleton />
          ) : messages.length === 0 ? (
            <div className="py-8">
              <p className="font-semibold">No messages yet</p>
              <p className="mt-1 text-muted-foreground">
                Write the first one below. {receiverName} sees it on their screen.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {messages.map((message, i) => {
                const isFromMe = message.from === "caregiver" && !message.senderName;
                const day = formatDay(message.timestamp);
                const startsDay = i === 0 || formatDay(messages[i - 1].timestamp) !== day;

                return (
                  <li key={message.id}>
                    {startsDay && (
                      <p className="py-3 text-center text-sm text-muted-foreground">{day}</p>
                    )}
                    <div className={cn("flex", isFromMe ? "justify-end" : "justify-start")}>
                      <div
                        className={cn(
                          "max-w-[80%] rounded-xl lg:max-w-xl px-4 py-2.5",
                          isFromMe
                            ? "bg-primary text-primary-foreground"
                            : "border border-border bg-card",
                        )}
                      >
                        {message.from === "caregiver" && message.senderName && (
                          <p className="text-sm font-semibold">{message.senderName}</p>
                        )}
                        <p className="whitespace-pre-wrap break-words">{message.text}</p>
                        <p
                          className={cn(
                            "mt-1 flex items-center gap-1 text-xs tabular-nums",
                            isFromMe ? "justify-end" : "text-muted-foreground",
                          )}
                        >
                          {formatTime(message.timestamp)}
                          {isFromMe &&
                            (message.isRead ? (
                              <CheckCheck role="img" aria-label="Read" className="h-4 w-4" />
                            ) : (
                              <Check role="img" aria-label="Sent" className="h-4 w-4" />
                            ))}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="border-t border-border bg-card py-4"
      >
        <div className={cn(pageWidth, "flex gap-2 px-6 lg:px-8")}>
          <input
            ref={inputRef}
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder={`Message ${receiverName}`}
            aria-label={`Message ${receiverName}`}
            className={cn(field, "h-11 py-0")}
          />
          <button
            type="submit"
            disabled={!newMessage.trim()}
            aria-label="Send message"
            className={cn(primaryButton, "h-11 w-11 px-0")}
          >
            <Send className="h-5 w-5" />
          </button>
        </div>
      </form>
    </div>
  );
}
