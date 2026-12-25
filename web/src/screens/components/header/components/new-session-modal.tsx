import React, { useState, useMemo } from 'react'
import { Button, Checkbox, Group, Modal, NumberInput, Text, Textarea } from '@mantine/core'
import { IconCodeAsterisk, IconHeading, IconHourglassHigh, IconVersions } from '@tabler/icons-react'
import { notifications as notify } from '@mantine/notifications'
import { useNavigate } from 'react-router-dom'
import { useStorage, UsedStorageKeys, type StorageArea, useData } from '~/shared'
import { pathTo, RouteIDs } from '~/routing'

/** Controls for the new session modal */
const controls = {
  // status code
  code: {
    def: 200,
    limits: { min: 200, max: 530 },
    key: UsedStorageKeys.NewSessionStatusCode,
    area: 'session' satisfies StorageArea as StorageArea,
  },
  // response headers
  head: {
    def: 'Content-Type: application/json\nServer: WebhookTester',
    limits: { maxCount: 10, minNameLen: 1, maxNameLen: 40, maxValueLen: 2048 },
    key: UsedStorageKeys.NewSessionHeadersList,
    area: 'session' satisfies StorageArea as StorageArea,
  },
  // response delay
  delay: {
    def: 0,
    limits: { min: 0, max: 60 },
    key: UsedStorageKeys.NewSessionSessionDelay,
    area: 'session' satisfies StorageArea as StorageArea,
  },
  // response body
  body: {
    def: '{"captured": true}',
    key: UsedStorageKeys.NewSessionResponseBody,
    area: 'session' satisfies StorageArea as StorageArea,
  },
  // destroy current session
  destroy: {
    def: true,
    key: UsedStorageKeys.NewSessionDestroyCurrentSession,
    area: 'session' satisfies StorageArea as StorageArea,
  },
}

/** Validation functions for the controls */
const validate: { [K in keyof typeof controls]: (v: unknown) => boolean } = {
  code: (v) => typeof v === 'number' && v >= controls.code.limits.min && v <= controls.code.limits.max,
  head: (v) => {
    if (typeof v !== 'string') {
      return false
    }

    const raw = headersTextToHeaders(v) // convert the text to headers

    return (
      raw.length <= controls.head.limits.maxCount && // check the count of headers
      raw.every(
        (h) =>
          h.name.length >= controls.head.limits.minNameLen && // check the name length (min)
          h.name.length <= controls.head.limits.maxNameLen && // check the name length (max)
          h.value.length <= controls.head.limits.maxValueLen && // check the value length (max)
          /^[a-zA-Z0-9-]+$/i.test(h.name) &&
          /^[^\r\n]*$/i.test(h.value) && // check the header name and value format
          h.name.trim().length > 0 &&
          h.value.trim().length > 0 // check the header name and value are not empty
      )
    )
  },
  delay: (v) => typeof v === 'number' && v >= controls.delay.limits.min && v <= controls.delay.limits.max,
  body: (v) => typeof v === 'string',
  destroy: (v) => typeof v === 'boolean',
}

// Edits are disposable drafts. Only the creation form remembers defaults between openings.
function useResponseField<T>(field: { def: T; key: UsedStorageKeys; area: StorageArea }, initial?: T) {
  const defaults = useStorage<T>(field.def, field.key, field.area)
  const draft = useState<T>(initial ?? field.def)
  return initial === undefined ? defaults : draft
}

export const NewSessionModal: React.FC<{
  editing?: boolean
  opened: boolean
  onClose: () => void
}> = ({ opened, onClose, editing = false }) => {
  const navigate = useNavigate()
  const { session, newSession, updateSession, destroySession } = useData()
  const [loading, setLoading] = useState(false)
  const target = editing ? session : null
  const initialBody = target ? new TextDecoder().decode(target.responseBody) : undefined
  const [status, setStatus] = useResponseField<number>(controls.code, target?.responseCode)
  const [headers, setHeaders] = useResponseField<string>(
    controls.head,
    target?.responseHeaders.map(({ name, value }) => `${name}: ${value}`).join('\n')
  )
  const [delay, setDelay] = useResponseField<number>(controls.delay, target?.responseDelay)
  const [body, setBody] = useResponseField<string>(controls.body, initialBody)
  const [destroy, setDestroy] = useStorage<boolean>(controls.destroy.def, controls.destroy.key, controls.destroy.area)

  const wrongStatusCode = useMemo(() => !validate.code(status), [status])
  const wrongHeaders = useMemo(() => !validate.head(headers), [headers])
  const wrongDelay = useMemo(() => !validate.delay(delay), [delay])
  const wrongResponseBody = Array.from(body).length > 10240
  const saveDisabled = useMemo(
    () => wrongStatusCode || wrongHeaders || wrongDelay || wrongResponseBody,
    [wrongStatusCode, wrongHeaders, wrongDelay, wrongResponseBody]
  )

  const handleSave = () => {
    // if any of the fields are invalid, return (kinda fuse)
    if (wrongStatusCode || wrongHeaders || wrongDelay || wrongResponseBody) {
      return
    }

    const settings = {
      statusCode: status,
      headers: headersTextToHeaders(headers),
      delay,
      responseBody: target && initialBody === body ? target.responseBody : new TextEncoder().encode(body),
    }
    setLoading(true)

    if (target) {
      updateSession(target.sID, settings)
        .then(() => {
          notify.show({ title: 'Response saved', message: `HTTP ${status} · ${delay}s`, color: 'teal' })
          onClose()
        })
        .catch((error) => notify.show({ title: 'Failed to save response', message: String(error), color: 'red' }))
        .finally(() => setLoading(false))
      return
    }

    const id = notify.show({ title: 'Creating new WebHook', message: null, autoClose: false, loading: true })

    newSession(settings)
      .then((opts) => {
        notify.update({
          id,
          title: 'A new WebHook has been created!',
          message: null,
          color: 'green',
          autoClose: 7000,
          loading: false,
        })

        if (destroy && !!session) {
          destroySession(session.sID)
            .then((slow) => slow())
            .catch((err) => {
              notify.show({
                title: 'Failed to destroy current WebHook',
                message: String(err),
                color: 'red',
                autoClose: 5000,
              })
            })
        }

        onClose()

        navigate(pathTo(RouteIDs.SessionAndRequest, opts.sID))
      })
      .catch((err) => {
        notify.update({
          id,
          title: 'Failed to create new WebHook',
          message: String(err),
          color: 'red',
          loading: false,
        })
      })
      .finally(() => setLoading(false))
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="md"
      overlayProps={{ backgroundOpacity: 0.55, blur: 3 }}
      title={
        <Text size="lg" fw={700}>
          {editing ? 'Edit response' : 'Configure URL'}
        </Text>
      }
      centered
    >
      <NumberInput
        my="sm"
        label="Default status code"
        placeholder="200"
        allowDecimal={false}
        leftSection={<IconCodeAsterisk />}
        min={controls.code.limits.min}
        max={controls.code.limits.max}
        error={wrongStatusCode && 'Enter a status code from 200 to 530'}
        disabled={loading}
        value={status}
        onChange={(v: string | number): void => setStatus(typeof v === 'string' ? parseInt(v, 10) : v)}
      />
      <Group gap="xs">
        {[200, 403, 500].map((code) => (
          <Button
            key={code}
            size="compact-sm"
            disabled={loading}
            variant={status === code ? 'filled' : 'light'}
            color={code === 200 ? 'teal' : 'red'}
            onClick={() => setStatus(code)}
          >
            {code}
          </Button>
        ))}
      </Group>
      <Textarea
        my="sm"
        label="Response headers"
        placeholder={'Content-Type: application/json\nServer: WebhookTester\nX-Request-Id: 3C27:3A7ABF:250756C'}
        leftSection={<IconHeading />}
        styles={{ input: { fontFamily: 'monospace', fontSize: '0.9em' } }}
        minRows={2}
        maxRows={10}
        error={wrongHeaders && 'Use one Name: value pair per line, up to 10 headers'}
        disabled={loading}
        value={headers}
        onChange={(e) => setHeaders(e.currentTarget.value)}
        autosize
      />
      <NumberInput
        my="sm"
        label="Response delay (0–60 seconds)"
        placeholder="0"
        allowDecimal={false}
        leftSection={<IconHourglassHigh />}
        min={controls.delay.limits.min}
        max={controls.delay.limits.max}
        error={wrongDelay && 'Enter a delay from 0 to 60 seconds'}
        disabled={loading}
        value={delay}
        onChange={(v: string | number): void => setDelay(typeof v === 'string' ? parseInt(v, 10) : v)}
      />
      <Textarea
        my="sm"
        label="Response body"
        placeholder={'{"message": "Hello, World!"}'}
        leftSection={<IconVersions />}
        styles={{ input: { fontFamily: 'monospace', fontSize: '0.9em' } }}
        minRows={1}
        maxRows={15}
        error={wrongResponseBody && 'Maximum 10,240 characters'}
        disabled={loading}
        value={body}
        onChange={(e) => setBody(e.currentTarget.value)}
        autosize
      />
      <Group mt="xl" justify={editing ? 'flex-end' : 'space-between'}>
        {!editing && (
          <Checkbox
            my="sm"
            label="Destroy current session"
            disabled={loading}
            checked={destroy}
            onChange={(e) => setDestroy(e.currentTarget.checked)}
          />
        )}
        <Button
          variant="filled"
          color="green"
          size="md"
          radius="xl"
          onClick={handleSave}
          disabled={saveDisabled}
          loading={loading}
          data-autofocus
        >
          {editing ? 'Save response' : 'Create'}
        </Button>
      </Group>
    </Modal>
  )
}

/** Convert text to headers */
const headersTextToHeaders = (text: string): Array<{ name: string; value: string }> =>
  text
    .split('\n') // split by each line
    .map((line) => line.trim()) // trim each line
    .filter((line) => line.length > 0) // filter out empty lines
    .map((line) => {
      const colon = line.indexOf(':')
      return { name: colon < 0 ? '' : line.slice(0, colon).trim(), value: line.slice(colon + 1).trim() }
    })
