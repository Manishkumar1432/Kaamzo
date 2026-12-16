import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Card, Divider, Text, TextInput, useTheme } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { Conversation, Message } from "./screenTypes";
import { TopHeader, ErrorBanner, styles } from "./shared";

export function MessagesScreen() {
  const { user } = useAuth();
  const theme = useTheme();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get("/messages/conversations");
      setConversations(response.data as Conversation[]);
      setError("");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => {
    if (!selected) return;
    api.get(`/messages/conversations/${selected._id}`).then((response) => setMessages(response.data as Message[])).catch((reason) => setError(errorMessage(reason)));
  }, [selected]);

  async function send() {
    if (!selected || !body.trim()) return;
    setSending(true);
    try {
      const response = await api.post(`/messages/conversations/${selected._id}`, { body: body.trim() });
      setMessages((previous) => [...previous, response.data as Message]);
      setBody("");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setSending(false); }
  }

  return (
    <Page>
      <TopHeader eyebrow="Coordinated communication" title="Talk to our team" detail="Customer and provider conversations are coordinated by the Kaamzo team." />
      <ErrorBanner message={error} retry={() => void load()} />
      {selected ? (
        <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
          <View style={styles.between}><Text variant="titleMedium">Request {selected.bookingId?.bookingId}</Text><Button compact onPress={() => setSelected(null)}>Back</Button></View>
          <Divider />
          {messages.map((message) => <View key={message._id} style={[styles.messageBubble, { backgroundColor: message.senderId === user?.id ? theme.colors.primaryContainer : theme.colors.surfaceVariant }]}>
            <Text>{message.body}</Text><Text style={styles.mutedSmall}>{new Date(message.createdAt).toLocaleString()}</Text>
          </View>)}
          <TextInput mode="outlined" label="Message the admin team" value={body} onChangeText={setBody} multiline />
          <Button mode="contained" loading={sending} disabled={!body.trim()} onPress={send}>Send message</Button>
        </Card.Content></Card>
      ) : (
        <>
          {loading ? <LoadingState /> : conversations.map((conversation) => (
            <Card key={conversation._id} style={styles.bookingCard} onPress={() => setSelected(conversation)}>
              <Card.Content style={styles.between}><View><Text variant="titleMedium">Request {conversation.bookingId?.bookingId}</Text><Text style={styles.mutedSmall}>Admin-coordinated conversation</Text></View><Button onPress={() => setSelected(conversation)}>Open</Button></Card.Content>
            </Card>
          ))}
          {!conversations.length ? <EmptyState title="No conversations yet" body="Send a booking request and the Kaamzo team will coordinate with you here." /> : null}
        </>
      )}
    </Page>
  );
}
