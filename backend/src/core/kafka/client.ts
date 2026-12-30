import { Kafka, logLevel } from 'kafkajs';
import { readEnv } from '../../config';

export function createKafka(clientId: string, requestTimeout = 3000): Kafka {
  const brokers = readEnv('KAFKA_BROKERS', '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!brokers.length) brokers.push('127.0.0.1:9092');
  return new Kafka({
    clientId,
    brokers,
    logLevel: logLevel.NOTHING,
    connectionTimeout: 1000,
    requestTimeout,
    retry: { retries: 1 },
  });
}
