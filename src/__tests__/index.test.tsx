import { Mqtt, type ConnectOptions } from '../index';
import NativeMqttClient from '../NativeMqttClient';

// The native TurboModule can't load in Jest, so mock it and assert the JS
// wrapper forwards arguments correctly (the native LWT behaviour itself is
// covered by the end-to-end emulator/simulator tests).
jest.mock('../NativeMqttClient', () => ({
  __esModule: true,
  default: {
    connect: jest.fn(() => Promise.resolve('Connected')),
    disconnect: jest.fn(() => Promise.resolve('Disconnected')),
    subscribe: jest.fn(() => Promise.resolve('Subscribed')),
    unsubscribe: jest.fn(() => Promise.resolve('Unsubscribed')),
    publish: jest.fn(() => Promise.resolve('Published')),
    publishBinary: jest.fn(() => Promise.resolve('Published')),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));

const native = NativeMqttClient as jest.Mocked<typeof NativeMqttClient>;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Mqtt.connect options', () => {
  it('forwards an empty options object when none is provided (backward compatible)', async () => {
    await Mqtt.connect('tcp://broker:1883', 'user', 'pass');
    expect(native.connect).toHaveBeenCalledWith(
      'tcp://broker:1883',
      'user',
      'pass',
      {}
    );
  });

  it('forwards clientId, keepAlive, cleanSession and the will unchanged', async () => {
    const options: ConnectOptions = {
      clientId: 'device-42',
      keepAlive: 5,
      cleanSession: false,
      will: {
        topic: 'devices/device-42/status',
        payload: 'offline',
        qos: 1,
        retain: false,
      },
    };
    await Mqtt.connect('tcp://broker:1883', '', '', options);
    expect(native.connect).toHaveBeenCalledWith(
      'tcp://broker:1883',
      '',
      '',
      options
    );
  });

  it('forwards a will-only options object', async () => {
    const options: ConnectOptions = {
      will: { topic: 'status', payload: 'offline' },
    };
    await Mqtt.connect('tcp://broker:1883', '', '', options);
    expect(native.connect).toHaveBeenCalledWith(
      'tcp://broker:1883',
      '',
      '',
      options
    );
  });
});

describe('Mqtt default QoS handling is unchanged', () => {
  it('subscribe defaults QoS to 1', async () => {
    await Mqtt.subscribe('topic');
    expect(native.subscribe).toHaveBeenCalledWith('topic', 1);
  });

  it('publish defaults QoS to 1', async () => {
    await Mqtt.publish('topic', 'message');
    expect(native.publish).toHaveBeenCalledWith('topic', 'message', 1);
  });
});

describe('Mqtt.publishBinary', () => {
  // base64 of bytes [0x00,0x01,0x02,0x7F,0x80,0xFF,0xAA,0x55]
  const blob = 'AAECf4D/qlU=';

  it('forwards the base64 payload with default QoS 1', async () => {
    await Mqtt.publishBinary('bin/topic', blob);
    expect(native.publishBinary).toHaveBeenCalledWith('bin/topic', blob, 1);
  });

  it('forwards an explicit QoS', async () => {
    await Mqtt.publishBinary('bin/topic', blob, 2);
    expect(native.publishBinary).toHaveBeenCalledWith('bin/topic', blob, 2);
  });
});
