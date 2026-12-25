import { Burger, Button, Center, Group, Image, Popover, Text } from '@mantine/core'
import { useClipboard, useDisclosure } from '@mantine/hooks'
import { notifications as notify } from '@mantine/notifications'
import {
  IconAdjustmentsAlt,
  IconBrandGithubFilled,
  IconBuildingTunnel,
  IconCirclePlusFilled,
  IconCopy,
  IconEdit,
  IconRefreshAlert,
  IconUsersGroup,
} from '@tabler/icons-react'
import React, { useCallback } from 'react'
import { Link } from 'react-router-dom'
import type { SemVer } from 'semver'
import LogoTextSvg from '~/assets/logo-text.svg'
import { useData, useSettings } from '~/shared'
import { NewSessionModal, SessionSwitch, UISettings } from './components'

export const Header: React.FC<{
  currentVersion: SemVer | null
  latestVersion: SemVer | null
  isBurgerOpened: boolean
  onBurgerClick: () => void
}> = ({ currentVersion, latestVersion, isBurgerOpened = false, onBurgerClick = () => {} }) => {
  const clipboard = useClipboard({ timeout: 500 })
  const { session, webHookUrl, allSessionIDs } = useData()
  const { tunnelEnabled, tunnelUrl } = useSettings()
  const [isNewSessionModalOpened, newSessionModalHandlers] = useDisclosure(false)

  const [editing, editHandlers] = useDisclosure(false)

  const isUpdateAvailable: boolean | null =
    currentVersion && latestVersion && currentVersion.compare(latestVersion) === -1

  /** Handle copying the webhook URL to the clipboard */
  const handleCopyWebhookUrl = useCallback(() => {
    if (webHookUrl) {
      clipboard.copy(webHookUrl.toString())

      notify.show({
        title: 'Webhook URL copied',
        message: 'The URL has been copied to your clipboard.',
        color: 'lime',
        autoClose: 3000,
      })
    }
  }, [clipboard, webHookUrl])

  return (
    <>
      {editing && session && <NewSessionModal key={session.sID} opened editing onClose={editHandlers.close} />}
      <NewSessionModal opened={isNewSessionModalOpened} onClose={newSessionModalHandlers.close} />

      <Group h="100%" px="sm" gap="xs" wrap="nowrap" justify="space-between">
        <Burger
          aria-label="Toggle requests"
          opened={isBurgerOpened}
          onClick={onBurgerClick}
          hiddenFrom="sm"
          size="sm"
        />
        <Group visibleFrom="sm">
          <Image
            alt="Webhook Tester"
            src={LogoTextSvg}
            h={20}
            w="auto"
            fit="scale-down"
            title={currentVersion ? 'v' + currentVersion.toString() : undefined}
          />

          {tunnelEnabled && !!tunnelUrl && window.location.hostname !== tunnelUrl.hostname && (
            <Button
              variant="default"
              size="xs"
              visibleFrom="md"
              leftSection={<IconBuildingTunnel size="1.3em" />}
              component={Link}
              to={tunnelUrl.toString()}
              target="_blank"
            >
              Tunnel
            </Button>
          )}
          <Button.Group visibleFrom="xl">
            {isUpdateAvailable && !!latestVersion ? (
              <Button
                variant="default"
                size="xs"
                leftSection={<IconRefreshAlert size="1.3em" />}
                component={Link}
                to={__LATEST_RELEASE_LINK__}
                rel="preload"
                target="_blank"
              >
                Update available {!!latestVersion && <>(v{latestVersion.toString()})</>}
              </Button>
            ) : (
              <Button
                variant="default"
                size="xs"
                leftSection={<IconBrandGithubFilled size="1.3em" />}
                component={Link}
                to={__GITHUB_PROJECT_LINK__}
                target="_blank"
              >
                GitHub
              </Button>
            )}
          </Button.Group>
        </Group>
        <Group>
          <Button.Group>
            <Popover width={250} position="bottom" shadow="md" withArrow>
              <Popover.Target>
                <Button aria-label="UI settings" px="sm" variant="default">
                  <IconAdjustmentsAlt size="1.3em" />
                  <Text component="span" visibleFrom="sm" size="sm" ml="xs">
                    UI settings
                  </Text>
                </Button>
              </Popover.Target>
              <Popover.Dropdown>
                <UISettings />
              </Popover.Dropdown>
            </Popover>

            {allSessionIDs.length > 1 && (
              <Popover position="bottom" shadow="md" withArrow>
                <Popover.Target>
                  <Button px="sm" variant="default" aria-label="WebHooks">
                    <IconUsersGroup size="1.3em" />
                    <Text component="span" visibleFrom="sm" size="sm" ml="xs">
                      WebHooks
                    </Text>
                  </Button>
                </Popover.Target>
                <Popover.Dropdown>
                  <Center>
                    <SessionSwitch />
                  </Center>
                </Popover.Dropdown>
              </Popover>
            )}

            <Button
              leftSection={<IconCopy size="1.2em" />}
              variant="default"
              onClick={handleCopyWebhookUrl}
              disabled={!webHookUrl}
              visibleFrom="lg"
            >
              Copy URL
            </Button>

            <Button
              aria-label="Edit response"
              title="Edit response"
              variant="light"
              color="teal"
              px="sm"
              onClick={editHandlers.open}
              disabled={!session}
            >
              <IconEdit size="1.2em" />
              <Text component="span" visibleFrom="md" size="sm" ml="xs">
                Edit response
              </Text>
            </Button>
            <Button aria-label="New URL" px="sm" color="teal" onClick={newSessionModalHandlers.open}>
              <IconCirclePlusFilled size="1.3em" />
              <Text component="span" size="sm" ml="xs">
                New URL
              </Text>
            </Button>
          </Button.Group>
        </Group>
      </Group>
    </>
  )
}
