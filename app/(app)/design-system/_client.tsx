'use client';

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { ClassificationBadge } from "@/components/ui/classification-badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { LoadingSpinner, Spinner } from "@/components/ui/loading-spinner";
import { Skeleton, SkeletonText, LoadingRegion } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { BRAND_COLORS, QUALITY_COLORS } from '@/lib/design-system/quality-colors';
import { Heading, Text } from "@/components/ui/typography";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { InfoTooltip } from "@/components/ui/info-tooltip";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useNotification } from "@/app/contexts/NotificationContext";
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalDescription,
  ModalBody,
  ModalFooter,
} from "@/components/ui/modal";
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Settings01Icon,
  Add01Icon,
  Delete01Icon,
  Tick01Icon,
  Cancel01Icon,
  ArrowRight01Icon,
  Sun01Icon,
  Moon02Icon,
  Search01Icon,
  Notification01Icon,
  UserIcon,
  Mail01Icon,
  DashboardSquare02Icon,
  GoogleSheetIcon,
  Task01Icon,
  ScrollIcon,
  Configuration01Icon,
  EditTableIcon,
  CheckListIcon,
  HelpCircleIcon,
  ArrowDown01Icon,
  Home01Icon,
  Calendar01Icon,
  Folder01Icon,
  Edit01Icon,
  Copy01Icon,
  Download01Icon,
  Upload01Icon,
  Share01Icon,
  Link01Icon,
  FilterIcon,
  SortingDownIcon,
  MoreHorizontalIcon,
  MoreVerticalIcon,
  InformationCircleIcon,
  AlertCircleIcon,
  CheckmarkCircle01Icon,
  RefreshIcon,
  Logout01Icon,
  Login01Icon,
} from "@hugeicons/core-free-icons";
import { useState, useEffect } from "react";

// Navigation structure
const navSections = [
  {
    title: "Foundations",
    items: [
      { id: "colors", label: "Colors" },
      { id: "typography", label: "Typography" },
      { id: "spacing", label: "Spacing" },
      { id: "icons", label: "Icons" },
      { id: "border-radius", label: "Border Radius" },
    ]
  },
  {
    title: "Components",
    items: [
      { id: "buttons", label: "Buttons" },
      { id: "form-inputs", label: "Form Inputs" },
      { id: "form-controls", label: "Form Controls" },
      { id: "segmented-control", label: "Segmented Control" },
      { id: "date-picker", label: "Date Picker" },
      { id: "cards", label: "Cards" },
      { id: "modals", label: "Modals" },
      { id: "badges", label: "Badges" },
    ]
  },
  {
    title: "Feedback",
    items: [
      { id: "loading-states", label: "Loading States" },
      { id: "empty-states", label: "Empty States" },
      { id: "toasts", label: "Toast & Alerts" },
      { id: "tooltips", label: "Tooltips" },
    ]
  },
  {
    title: "Polish",
    items: [
      { id: "text-wrapping", label: "Text Wrapping" },
      { id: "tabular-numbers", label: "Tabular Numbers" },
      { id: "transitions", label: "Transitions" },
      { id: "image-outlines", label: "Image Outlines" },
      { id: "concentric-radius", label: "Concentric Radius" },
    ]
  },
  {
    title: "Patterns",
    items: [
      { id: "navigation", label: "Navigation" },
      { id: "selector-cards", label: "Selector Cards" },
      { id: "wow-classes", label: "WoW Class Colors" },
    ]
  }
];

// Section wrapper component for consistent styling
function Section({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8">
      {children}
    </section>
  );
}

// Section header component
function SectionHeader({
  title,
  description
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-8">
      <h2 className="text-2xl font-bold text-foreground">{title}</h2>
      {description && (
        <p className="text-foreground-secondary mt-1">{description}</p>
      )}
    </div>
  );
}

// Subsection header
function SubsectionHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-4">
      <h3 className="text-lg font-semibold text-foreground">{title}</h3>
      {description && (
        <p className="text-sm text-muted-foreground mt-1">{description}</p>
      )}
    </div>
  );
}

// Preview card for component examples
function PreviewCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <Card className={`p-6 ${className}`}>
      {children}
    </Card>
  );
}

// Code block
function CodeBlock({ children }: { children: string }) {
  return (
    <div className="bg-background border border-border rounded-lg p-4 mt-4">
      <code className="text-sm text-accent">{children}</code>
    </div>
  );
}

export default function DesignSystemPage() {
  const [darkMode, setDarkMode] = useState(true);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [modalSize, setModalSize] = useState<'sm' | 'default' | 'lg' | 'xl' | 'full'>('default');
  const [buttonLoading, setButtonLoading] = useState(false);
  const [demoSaving, setDemoSaving] = useState(false);
  const [handoffLoaded, setHandoffLoaded] = useState(false);
  const [skeletonReplay, setSkeletonReplay] = useState(0);
  const [activeSection, setActiveSection] = useState("colors");
  const { showNotification } = useNotification();

  const toggleTheme = () => {
    setDarkMode(!darkMode);
    document.documentElement.classList.toggle('dark');
  };

  // Track active section on scroll
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: "-100px 0px -80% 0px" }
    );

    navSections.forEach((section) => {
      section.items.forEach((item) => {
        const element = document.getElementById(item.id);
        if (element) observer.observe(element);
      });
    });

    return () => observer.disconnect();
  }, []);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-14 sm:top-0 z-20 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground">Design System</h1>
            <p className="text-sm text-muted-foreground">LootList+ Component Library</p>
          </div>
          <div className="flex items-center gap-3">
            <HugeiconsIcon icon={Sun01Icon} size={16} className="text-foreground-secondary" />
            <Switch checked={darkMode} onCheckedChange={toggleTheme} />
            <HugeiconsIcon icon={Moon02Icon} size={16} className="text-foreground-secondary" />
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto flex">
        {/* Sidebar Navigation */}
        <aside className="hidden lg:block w-52 shrink-0">
          <nav className="sticky top-[4.5rem] sm:top-16 pt-8 pl-8 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <div className="space-y-6">
              {navSections.map((section) => (
                <div key={section.title}>
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    {section.title}
                  </h4>
                  <ul className="space-y-0.5">
                    {section.items.map((item) => (
                      <li key={item.id}>
                        <button
                          onClick={() => scrollToSection(item.id)}
                          className={`text-left py-1.5 text-sm transition-colors ${
                            activeSection === item.id
                              ? "text-accent font-medium"
                              : "text-foreground-secondary hover:text-foreground"
                          }`}
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 space-y-16 min-w-0">

          <p className="text-sm text-muted-foreground">
            Token values are normative in <code className="text-accent">DESIGN.md</code> at the repo root. This page shows how they render. It does not restate their exact numbers.
          </p>

          {/* ============================================== */}
          {/* FOUNDATIONS */}
          {/* ============================================== */}

          {/* Colors */}
          <Section id="colors">
            <SectionHeader
              title="Colors"
              description="Semantic color tokens for consistent theming across light and dark modes"
            />

            <div className="space-y-8">
              {/* Backgrounds */}
              <div>
                <SubsectionHeader title="Backgrounds" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <div className="h-20 rounded-xl bg-background border border-border flex items-center justify-center">
                      <span className="text-xs text-foreground-secondary">background</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Base page background</p>
                  </div>
                  <div className="space-y-2">
                    <div className="h-20 rounded-xl bg-background-subtle border border-border flex items-center justify-center">
                      <span className="text-xs text-foreground-secondary">background-subtle</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Sidebar, secondary areas</p>
                  </div>
                  <div className="space-y-2">
                    <Card className="h-20 flex items-center justify-center">
                      <span className="text-xs text-foreground-secondary">background-elevated</span>
                    </Card>
                    <p className="text-xs text-muted-foreground">Cards, modals, dropdowns</p>
                  </div>
                </div>
              </div>

              {/* Accent & Status */}
              <div>
                <SubsectionHeader title="Accent & Status" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    { name: 'accent', bg: 'bg-accent', fg: 'text-accent-foreground', desc: 'Primary brand' },
                    { name: 'success', bg: 'bg-success', fg: 'text-success-foreground', desc: 'Positive actions' },
                    { name: 'warning', bg: 'bg-warning', fg: 'text-warning-foreground', desc: 'Caution states' },
                    { name: 'error', bg: 'bg-error', fg: 'text-error-foreground', desc: 'Destructive actions' },
                    { name: 'discord', bg: 'bg-discord', fg: 'text-discord-foreground', desc: 'Discord integration' },
                    { name: 'standby', bg: 'bg-standby', fg: 'text-standby-foreground', desc: 'Benched, needs revision' },
                  ].map((color) => (
                    <div key={color.name} className="space-y-2">
                      <div className={`h-16 rounded-xl ${color.bg} flex items-center justify-center`}>
                        <span className={`text-xs font-medium ${color.fg}`}>{color.name}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{color.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Faction Colours */}
              <div>
                <SubsectionHeader title="Faction Colours" />
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <div className="h-16 rounded-xl bg-alliance" />
                    <p className="text-xs text-muted-foreground">alliance: Alliance faction</p>
                  </div>
                  <div className="space-y-2">
                    <div className="h-16 rounded-xl bg-horde" />
                    <p className="text-xs text-muted-foreground">horde: Horde faction</p>
                  </div>
                </div>
              </div>

              {/* Item Quality & Brand */}
              <div>
                <SubsectionHeader title="Item Quality & Brand" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {[
                    { name: 'quality-epic', bg: 'bg-quality-epic', desc: 'Epic item quality', value: QUALITY_COLORS.epic },
                    { name: 'quality-uncommon', bg: 'bg-quality-uncommon', desc: 'Uncommon item quality', value: QUALITY_COLORS.uncommon },
                    { name: 'brand-battlenet', bg: 'bg-brand-battlenet', desc: 'Battle.net', value: BRAND_COLORS.battlenet },
                    { name: 'brand-discord', bg: 'bg-brand-discord', desc: 'Discord brand', value: BRAND_COLORS.discord },
                    { name: 'brand-wcl', bg: 'bg-brand-wcl', desc: 'Warcraft Logs', value: BRAND_COLORS.wcl },
                  ].map((color) => (
                    <div key={color.name} className="space-y-2">
                      <div className={`h-16 rounded-xl ${color.bg}`} />
                      <p className="text-xs text-muted-foreground">{color.name}</p>
                      <p className="text-xs text-muted-foreground">{color.desc} ({color.value})</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  <code className="text-accent">brand-discord</code> is Discord&apos;s exact brand hex; the <code className="text-accent">discord</code> token above is a separate, theme-tuned Discord blue. Both exist on purpose.
                </p>
              </div>

              {/* Text Colors */}
              <div>
                <SubsectionHeader title="Text Colors" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-8">
                    <div className="space-y-1">
                      <p className="text-foreground font-medium">Primary Text</p>
                      <code className="text-xs text-muted-foreground">text-foreground</code>
                    </div>
                    <div className="space-y-1">
                      <p className="text-foreground-secondary font-medium">Secondary Text</p>
                      <code className="text-xs text-muted-foreground">text-foreground-secondary</code>
                    </div>
                    <div className="space-y-1">
                      <p className="text-muted-foreground font-medium">Muted Text</p>
                      <code className="text-xs text-muted-foreground">text-muted-foreground</code>
                    </div>
                    <div className="space-y-1">
                      <p className="text-accent font-medium">Accent Text</p>
                      <code className="text-xs text-muted-foreground">text-accent</code>
                    </div>
                  </div>
                </PreviewCard>
              </div>
            </div>
          </Section>

          {/* Typography */}
          <Section id="typography">
            <SectionHeader
              title="Typography"
              description="Poppins font family with a consistent sizing scale"
            />

            <div className="space-y-8">
              {/* Type Scale */}
              <div>
                <SubsectionHeader title="Type Scale" />
                <PreviewCard>
                  <div className="space-y-4">
                    {[
                      { text: 'Page Title', class: 'text-5xl font-bold' },
                      { text: 'Large Heading', class: 'text-4xl font-bold' },
                      { text: 'Section Heading', class: 'text-3xl font-bold' },
                      { text: 'Subsection', class: 'text-2xl font-semibold' },
                      { text: 'Card Title', class: 'text-xl font-semibold' },
                      { text: 'Emphasized Text', class: 'text-lg font-medium' },
                      { text: 'Emphasized Body', class: 'text-15' },
                      { text: 'Larger Body', class: 'text-md' },
                      { text: 'Default Body Text', class: 'text-base' },
                      { text: 'Small Text / Labels', class: 'text-sm' },
                      { text: 'Tiny Text / Badges', class: 'text-xs' },
                    ].map((item, i) => (
                      <div key={i} className="flex items-baseline justify-between border-b border-border pb-3 last:border-0 last:pb-0">
                        <span className={item.class}>{item.text}</span>
                        <span className="text-xs text-muted-foreground">{item.class}</span>
                      </div>
                    ))}
                  </div>
                </PreviewCard>
                <p className="text-xs text-muted-foreground mt-2">
                  Exact pixel values for every step, including the pixel-named and display aliases, are in <code className="text-accent">DESIGN.md</code> § Typography.
                </p>
              </div>

              {/* Reading Measure */}
              <div>
                <SubsectionHeader title="Reading Measure" />
                <PreviewCard>
                  <div className="prose-measure">
                    <p className="text-foreground-secondary">
                      Long lines of text are harder to track from the end of one line to the start of the next, especially in body copy meant to be read start to finish rather than scanned. Capping the measure, the number of characters per line, at roughly seventy characters keeps the eye&apos;s return sweep short and steady, which is why editorial typography has settled on somewhere between forty five and seventy five characters as the practical range for comfortable reading. This paragraph exists only to demonstrate that constraint: at a wide viewport its line should visibly wrap well before reaching the edge of the surrounding content area, proving the seventy character cap is doing real work rather than being declared and never exercised.
                    </p>
                  </div>
                </PreviewCard>
                <p className="text-xs text-muted-foreground mt-2">
                  Long-form public pages (blog, research, compare, pricing FAQ) cap their reading line at <code className="text-accent">.prose-measure</code> (<code className="text-accent">max-width: 70ch</code>). Not used inside the authenticated app; shown here for completeness.
                </p>
              </div>

              {/* Heading Component */}
              <div>
                <SubsectionHeader
                  title="Heading Component"
                  description="Semantic headings with automatic styling"
                />
                <PreviewCard>
                  <div className="space-y-4">
                    {[1, 2, 3, 4, 5, 6].map((level) => (
                      <div key={level} className="flex items-baseline justify-between">
                        <Heading level={level as 1 | 2 | 3 | 4 | 5 | 6}>Heading Level {level}</Heading>
                        <code className="text-xs text-muted-foreground">{`<Heading level={${level}}>`}</code>
                      </div>
                    ))}
                  </div>
                </PreviewCard>
              </div>

              {/* Text Component */}
              <div>
                <SubsectionHeader
                  title="Text Component"
                  description="Body text with size, weight, and color variants"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Sizes</Text>
                    <div className="space-y-2">
                      <Text size="lg">Large</Text>
                      <Text size="md">Medium</Text>
                      <Text size="base">Base</Text>
                      <Text size="sm">Small</Text>
                      <Text size="xs">Tiny</Text>
                    </div>
                  </PreviewCard>
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Colors</Text>
                    <div className="space-y-2">
                      <Text color="default">Default</Text>
                      <Text color="secondary">Secondary</Text>
                      <Text color="muted">Muted</Text>
                      <Text color="accent">Accent</Text>
                      <Text color="success">Success</Text>
                      <Text color="destructive">Destructive</Text>
                    </div>
                  </PreviewCard>
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Weights</Text>
                    <div className="space-y-2">
                      <Text weight="normal">Normal</Text>
                      <Text weight="medium">Medium</Text>
                      <Text weight="semibold">Semibold</Text>
                      <Text weight="bold">Bold</Text>
                    </div>
                  </PreviewCard>
                </div>
              </div>

              {/* Label Text */}
              <div>
                <SubsectionHeader title="Label Text" description="Consolidated into Text, no longer a separate uppercase treatment" />
                <PreviewCard>
                  <div className="flex gap-8">
                    <div>
                      <Text size="sm" weight="semibold" color="secondary" as="span">Extra Small</Text>
                      <p className="text-xs text-muted-foreground mt-1">12px, not uppercase (was 10px uppercase pre-migration)</p>
                    </div>
                    <div>
                      <Text size="sm" weight="semibold" color="secondary" as="span">Small</Text>
                      <p className="text-xs text-muted-foreground mt-1">12px, not uppercase</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-4">
                    This is the app&apos;s only label convention: <code className="text-accent">Label</code> for form fields, <code className="text-accent">Text</code> for section headings. The former uppercase label treatment and its dedicated class were removed in Phase 08.
                  </p>
                </PreviewCard>
              </div>
            </div>
          </Section>

          {/* Spacing */}
          <Section id="spacing">
            <SectionHeader
              title="Spacing"
              description="Consistent spacing scale for padding, margins, and gaps"
            />

            <div className="space-y-8">
              {/* Scale */}
              <div>
                <SubsectionHeader title="Spacing Scale" />
                <PreviewCard>
                  <div className="space-y-3">
                    {[
                      { name: '1', value: '4px', usage: 'Tight inline spacing' },
                      { name: '2', value: '8px', usage: 'Compact element gaps' },
                      { name: '3', value: '12px', usage: 'Standard element gaps' },
                      { name: '4', value: '16px', usage: 'Card content, form fields' },
                      { name: '6', value: '24px', usage: 'Card padding, modal sections' },
                      { name: '8', value: '32px', usage: 'Page padding, major sections' },
                      { name: '12', value: '48px', usage: 'Page section dividers' },
                    ].map((item) => (
                      <div key={item.name} className="flex items-center gap-4">
                        <div className="bg-accent h-4 rounded" style={{ width: item.value }} />
                        <span className="text-sm font-medium w-8">{item.name}</span>
                        <span className="text-sm text-muted-foreground w-16">{item.value}</span>
                        <span className="text-xs text-muted-foreground">{item.usage}</span>
                      </div>
                    ))}
                  </div>
                </PreviewCard>
              </div>

              {/* Common Patterns */}
              <div>
                <SubsectionHeader title="Common Patterns" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Page Layout</Text>
                    <div className="border border-dashed border-accent/50 rounded-lg">
                      <div className="bg-accent/10 p-8">
                        <div className="bg-background rounded text-center py-4 text-sm text-muted-foreground">
                          Content area with p-8
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">Page content: <code className="text-accent">p-8</code> (32px)</p>
                  </PreviewCard>
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Card Padding</Text>
                    <div className="border border-dashed border-accent/50 rounded-lg">
                      <div className="bg-accent/10 p-6">
                        <div className="bg-background rounded text-center py-4 text-sm text-muted-foreground">
                          Card with p-6
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">Cards/Modals: <code className="text-accent">p-6</code> (24px)</p>
                  </PreviewCard>
                </div>
              </div>

              {/* Guidelines */}
              <PreviewCard className="bg-background">
                <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-4">Quick Reference</Text>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="space-y-2">
                    <p><strong>Page padding:</strong> <code className="text-accent">p-8</code></p>
                    <p><strong>Card/Modal padding:</strong> <code className="text-accent">p-6</code></p>
                    <p><strong>Compact containers:</strong> <code className="text-accent">p-4</code></p>
                  </div>
                  <div className="space-y-2">
                    <p><strong>Page sections:</strong> <code className="text-accent">space-y-6</code></p>
                    <p><strong>Card sections:</strong> <code className="text-accent">space-y-4</code></p>
                    <p><strong>Inline elements:</strong> <code className="text-accent">gap-2</code> to <code className="text-accent">gap-4</code></p>
                  </div>
                </div>
              </PreviewCard>
            </div>
          </Section>

          {/* Icons */}
          <Section id="icons">
            <SectionHeader
              title="Icons"
              description="HugeIcons Standard Stroke style, matching Figma designs"
            />

            <div className="space-y-8">
              {/* Navigation Icons */}
              <div>
                <SubsectionHeader title="Navigation" />
                <div className="flex flex-wrap gap-3">
                  {[
                    { icon: DashboardSquare02Icon, label: 'Overview' },
                    { icon: GoogleSheetIcon, label: 'Master Sheet' },
                    { icon: Task01Icon, label: 'Loot Lists' },
                    { icon: ScrollIcon, label: 'Attendance' },
                    { icon: Configuration01Icon, label: 'Settings' },
                    { icon: EditTableIcon, label: 'Submissions' },
                    { icon: CheckListIcon, label: 'Raid Tracking' },
                    { icon: HelpCircleIcon, label: 'Help' },
                  ].map(({ icon: Icon, label }) => (
                    <Card key={label} className="flex flex-col items-center gap-2 p-3 min-w-[90px]">
                      <HugeiconsIcon icon={Icon} size={20} className="text-foreground" />
                      <span className="text-xs text-muted-foreground">{label}</span>
                    </Card>
                  ))}
                </div>
              </div>

              {/* Common Actions */}
              <div>
                <SubsectionHeader title="Common Actions" />
                <div className="flex flex-wrap gap-3">
                  {[
                    { icon: Add01Icon, label: 'Add' },
                    { icon: Delete01Icon, label: 'Delete' },
                    { icon: Edit01Icon, label: 'Edit' },
                    { icon: Tick01Icon, label: 'Tick' },
                    { icon: Cancel01Icon, label: 'Cancel' },
                    { icon: Copy01Icon, label: 'Copy' },
                    { icon: Download01Icon, label: 'Download' },
                    { icon: Upload01Icon, label: 'Upload' },
                    { icon: Share01Icon, label: 'Share' },
                    { icon: Link01Icon, label: 'Link' },
                    { icon: RefreshIcon, label: 'Refresh' },
                  ].map(({ icon: Icon, label }) => (
                    <Card key={label} className="flex flex-col items-center gap-2 p-3 w-16">
                      <HugeiconsIcon icon={Icon} size={20} className="text-foreground" />
                    </Card>
                  ))}
                </div>
              </div>

              {/* Status Icons */}
              <div>
                <SubsectionHeader title="Status & Feedback" />
                <div className="flex flex-wrap gap-3">
                  <Card className="flex flex-col items-center gap-2 p-3">
                    <HugeiconsIcon icon={CheckmarkCircle01Icon} size={20} className="text-success" />
                    <span className="text-xs text-muted-foreground">Success</span>
                  </Card>
                  <Card className="flex flex-col items-center gap-2 p-3">
                    <HugeiconsIcon icon={AlertCircleIcon} size={20} className="text-warning" />
                    <span className="text-xs text-muted-foreground">Warning</span>
                  </Card>
                  <Card className="flex flex-col items-center gap-2 p-3">
                    <HugeiconsIcon icon={Cancel01Icon} size={20} className="text-error" />
                    <span className="text-xs text-muted-foreground">Error</span>
                  </Card>
                  <Card className="flex flex-col items-center gap-2 p-3">
                    <HugeiconsIcon icon={InformationCircleIcon} size={20} className="text-info" />
                    <span className="text-xs text-muted-foreground">Info</span>
                  </Card>
                  <Card className="flex flex-col items-center gap-2 p-3">
                    <Spinner size="lg" className="text-foreground-secondary" />
                    <span className="text-xs text-muted-foreground">Loading</span>
                  </Card>
                </div>
              </div>

              {/* Sizes */}
              <div>
                <SubsectionHeader title="Icon Sizes" />
                <PreviewCard>
                  <div className="flex items-end gap-8">
                    {[
                      { size: 16, label: '16px' },
                      { size: 20, label: '20px (default)' },
                      { size: 24, label: '24px' },
                      { size: 32, label: '32px' },
                    ].map((item) => (
                      <div key={item.size} className="flex flex-col items-center gap-2">
                        <HugeiconsIcon icon={Settings01Icon} size={item.size} className="text-foreground" />
                        <span className="text-xs text-muted-foreground">{item.label}</span>
                      </div>
                    ))}
                  </div>
                </PreviewCard>
              </div>

              <CodeBlock>{`import { Settings01Icon } from "@hugeicons/core-free-icons"`}</CodeBlock>
            </div>
          </Section>

          {/* Border Radius */}
          <Section id="border-radius">
            <SectionHeader
              title="Border Radius"
              description="Consistent corner rounding for different contexts"
            />

            <PreviewCard>
              <div className="flex flex-wrap gap-6 items-end">
                {[
                  { class: 'rounded-sm', label: 'sm (4px)', w: 'w-16 h-16' },
                  { class: 'rounded-md', label: 'md (8px)', w: 'w-16 h-16' },
                  { class: 'rounded-lg', label: 'lg (12px)', w: 'w-16 h-16' },
                  { class: 'rounded-xl', label: 'xl (16px)', w: 'w-16 h-16' },
                  { class: 'rounded-pill-sm', label: 'pill-sm', w: 'w-20 h-10' },
                  { class: 'rounded-pill', label: 'pill', w: 'w-24 h-11' },
                  { class: 'rounded-full', label: 'full', w: 'w-16 h-16' },
                ].map((item) => (
                  <div key={item.class} className="text-center space-y-2">
                    <div className={`${item.w} bg-accent/20 border border-accent/40 ${item.class}`} />
                    <p className="text-xs text-muted-foreground">{item.label}</p>
                  </div>
                ))}
              </div>
            </PreviewCard>
          </Section>

          {/* ============================================== */}
          {/* COMPONENTS */}
          {/* ============================================== */}

          {/* Buttons */}
          <Section id="buttons">
            <SectionHeader
              title="Buttons"
              description="Pill-shaped. The main one is white in dark mode and dark in light mode. Never orange"
            />

            <div className="space-y-8">
              {/* Variants */}
              <div>
                <SubsectionHeader title="Variants" />
                <PreviewCard>
                  <div className="space-y-4">
                    <div>
                      <Text size="xs" color="muted" className="mb-2 uppercase tracking-wide">Standard</Text>
                      <div className="flex flex-wrap gap-3 items-center">
                        <Button variant="primary">Primary</Button>
                        <Button variant="primary-outline">Primary Outline</Button>
                        <Button variant="outline">Outline</Button>
                        <Button variant="ghost">Ghost</Button>
                        <Button variant="selected" aria-pressed="true">Selected</Button>
                        <Button variant="link">Link</Button>
                      </div>
                    </div>
                    <div>
                      <Text size="xs" color="muted" className="mb-2 uppercase tracking-wide">Destructive (Red)</Text>
                      <div className="flex flex-wrap gap-3 items-center">
                        <Button variant="destructive">Destructive</Button>
                        <Button variant="destructive-outline">Destructive Outline</Button>
                        <Button variant="destructive-ghost">Destructive Ghost</Button>
                      </div>
                    </div>
                    <div>
                      <Text size="xs" color="muted" className="mb-2 uppercase tracking-wide">Success (Green)</Text>
                      <div className="flex flex-wrap gap-3 items-center">
                        <Button variant="success">Success</Button>
                        <Button variant="success-outline">Success Outline</Button>
                        <Button variant="success-ghost">Success Ghost</Button>
                      </div>
                    </div>
                  </div>
                </PreviewCard>
              </div>

              {/* Sizes */}
              <div>
                <SubsectionHeader title="Sizes" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-4 items-center">
                    <Button size="sm">Small</Button>
                    <Button size="default">Default</Button>
                    <Button size="lg">Large</Button>
                    <Button size="icon"><HugeiconsIcon icon={Settings01Icon} size={16} /></Button>
                  </div>
                </PreviewCard>
              </div>

              {/* With Icons */}
              <div>
                <SubsectionHeader title="With Icons" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-4 items-center">
                    <Button variant="primary"><HugeiconsIcon icon={Add01Icon} size={16} /> Create</Button>
                    <Button variant="outline"><HugeiconsIcon icon={Settings01Icon} size={16} /> Settings</Button>
                    <Button variant="destructive"><HugeiconsIcon icon={Delete01Icon} size={16} /> Delete</Button>
                  </div>
                </PreviewCard>
              </div>

              {/* States */}
              <div>
                <SubsectionHeader title="States" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-4 items-center">
                    <Button variant="primary">Normal</Button>
                    <Button variant="primary" disabled>Disabled</Button>
                    <Button
                      variant="primary"
                      loading={buttonLoading}
                      onClick={() => {
                        setButtonLoading(true);
                        setTimeout(() => setButtonLoading(false), 2000);
                      }}
                    >
                      Save changes
                    </Button>
                  </div>
                </PreviewCard>
              </div>
            </div>
          </Section>

          {/* Form Inputs */}
          <Section id="form-inputs">
            <SectionHeader
              title="Form Inputs"
              description="Consistent input styling with pill and rounded variants"
            />

            <div className="space-y-8">
              {/* Focus Ring */}
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Every focusable primitive draws a visible ring from <code className="text-accent">--ring</code> (<code className="text-accent">focus-visible:ring-2 ring-ring ring-offset-2 ring-offset-background</code>). It shows for keyboard users only: press Tab to see it, click and it stays off.
                </p>
                <p className="text-xs text-muted-foreground">
                  In light mode the ring clears 3:1 contrast against the card surface but falls short against the page and modal surfaces (2.913 and 2.726 respectively); dark mode clears 3:1 against all three. Tracked for a future <code className="text-accent">--ring</code> value fix, not yet applied.
                </p>
              </div>

              {/* Input Variants */}
              <div>
                <SubsectionHeader title="Input" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label>Pill (Default)</Label>
                        <Input placeholder="Enter text..." />
                      </div>
                      <div className="space-y-2">
                        <Label>Rounded</Label>
                        <Input variant="rounded" placeholder="Enter text..." />
                      </div>
                    </div>
                  </PreviewCard>
                  <PreviewCard>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label>Disabled</Label>
                        <Input placeholder="Disabled" disabled />
                      </div>
                      <div className="space-y-2">
                        <Label>With Value</Label>
                        <Input defaultValue="Big Yikes" />
                      </div>
                    </div>
                  </PreviewCard>
                </div>
              </div>

              {/* Input Sizes */}
              <div>
                <SubsectionHeader title="Input Sizes" />
                <PreviewCard>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label size="sm">Small</Label>
                      <Input size="sm" placeholder="Small..." />
                    </div>
                    <div className="space-y-2">
                      <Label>Default</Label>
                      <Input placeholder="Default..." />
                    </div>
                    <div className="space-y-2">
                      <Label size="lg">Large</Label>
                      <Input size="lg" placeholder="Large..." />
                    </div>
                  </div>
                </PreviewCard>
              </div>

              {/* Select */}
              <div>
                <SubsectionHeader title="Select" />
                <PreviewCard>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Pill Select</Label>
                      <Select>
                        <option>Select option...</option>
                        <option>Option 1</option>
                        <option>Option 2</option>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Rounded Select</Label>
                      <Select variant="rounded">
                        <option>Select option...</option>
                        <option>Option 1</option>
                        <option>Option 2</option>
                      </Select>
                    </div>
                  </div>
                </PreviewCard>
              </div>

              {/* Textarea */}
              <div>
                <SubsectionHeader title="Textarea" />
                <PreviewCard>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Pill Textarea</Label>
                      <Textarea placeholder="Enter message..." />
                    </div>
                    <div className="space-y-2">
                      <Label>Rounded Textarea</Label>
                      <Textarea variant="rounded" placeholder="Enter message..." />
                    </div>
                  </div>
                </PreviewCard>
              </div>

            </div>
          </Section>

          {/* Form Controls */}
          <Section id="form-controls">
            <SectionHeader
              title="Form Controls"
              description="Toggle, checkbox and radio controls with primary (default) or accent variants"
            />

            <div className="space-y-8">
              {/* Switch */}
              <div>
                <SubsectionHeader title="Switch" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Primary (Default)</Text>
                        <div className="flex items-center gap-3">
                          <Switch defaultChecked />
                          <Label>Enabled</Label>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Accent</Text>
                        <div className="flex items-center gap-3">
                          <Switch defaultChecked variant="accent" />
                          <Label>Accent toggle</Label>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Unchecked</Text>
                        <div className="flex items-center gap-3">
                          <Switch />
                          <Label>Off</Label>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Disabled</Text>
                        <div className="flex items-center gap-3">
                          <Switch defaultChecked disabled />
                          <Label className="text-muted-foreground">Locked on</Label>
                        </div>
                      </div>
                    </div>
                  </PreviewCard>
                  <PreviewCard>
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Small</Text>
                        <div className="flex items-center gap-3">
                          <Switch size="sm" defaultChecked />
                          <Label size="sm">Compact toggle</Label>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Default size</Text>
                        <div className="flex items-center gap-3">
                          <Switch defaultChecked />
                          <Label>Standard toggle</Label>
                        </div>
                      </div>
                    </div>
                  </PreviewCard>
                </div>
                <CodeBlock>{`<Switch checked={value} onCheckedChange={setValue} variant="primary" size="default" />`}</CodeBlock>
              </div>

              {/* Checkbox */}
              <div>
                <SubsectionHeader title="Checkbox" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Primary (Default)</Text>
                        <div className="flex items-center gap-3">
                          <Checkbox id="cb-demo-1" defaultChecked />
                          <Label htmlFor="cb-demo-1">Checked</Label>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Accent</Text>
                        <div className="flex items-center gap-3">
                          <Checkbox id="cb-demo-accent" defaultChecked variant="accent" />
                          <Label htmlFor="cb-demo-accent">Accent checked</Label>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Checkbox id="cb-demo-2" />
                        <Label htmlFor="cb-demo-2">Unchecked</Label>
                      </div>
                      <div className="flex items-center gap-3">
                        <Checkbox id="cb-demo-3" defaultChecked disabled />
                        <Label htmlFor="cb-demo-3" className="text-muted-foreground">Disabled</Label>
                      </div>
                    </div>
                  </PreviewCard>
                  <PreviewCard>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Small</Text>
                        <div className="flex items-center gap-3">
                          <Checkbox id="cb-sm" size="sm" defaultChecked />
                          <Label htmlFor="cb-sm" size="sm">Small checkbox</Label>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Default size</Text>
                        <div className="flex items-center gap-3">
                          <Checkbox id="cb-df" defaultChecked />
                          <Label htmlFor="cb-df">Default checkbox</Label>
                        </div>
                      </div>
                    </div>
                  </PreviewCard>
                </div>
                <CodeBlock>{`<Checkbox checked={value} onCheckedChange={setValue} variant="primary" size="default" />`}</CodeBlock>
              </div>

              {/* Radio Group */}
              <div>
                <SubsectionHeader title="Radio Group" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Primary (Default)</Text>
                        <RadioGroup defaultValue="option-1">
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="option-1" id="rg-1" />
                            <Label htmlFor="rg-1">Option one</Label>
                          </div>
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="option-2" id="rg-2" />
                            <Label htmlFor="rg-2">Option two</Label>
                          </div>
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="option-3" id="rg-3" />
                            <Label htmlFor="rg-3">Option three</Label>
                          </div>
                        </RadioGroup>
                      </div>
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Accent</Text>
                        <RadioGroup defaultValue="accent-1">
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="accent-1" id="rg-a-1" variant="accent" />
                            <Label htmlFor="rg-a-1">Accent option</Label>
                          </div>
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="accent-2" id="rg-a-2" variant="accent" />
                            <Label htmlFor="rg-a-2">Another option</Label>
                          </div>
                        </RadioGroup>
                      </div>
                    </div>
                  </PreviewCard>
                  <PreviewCard>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Small</Text>
                        <RadioGroup defaultValue="sm-1">
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="sm-1" id="rg-sm-1" size="sm" />
                            <Label htmlFor="rg-sm-1" size="sm">Small option</Label>
                          </div>
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="sm-2" id="rg-sm-2" size="sm" />
                            <Label htmlFor="rg-sm-2" size="sm">Another option</Label>
                          </div>
                        </RadioGroup>
                      </div>
                      <div className="space-y-2">
                        <Text size="xs" color="muted">Disabled</Text>
                        <RadioGroup defaultValue="dis-1" disabled>
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="dis-1" id="rg-dis-1" />
                            <Label htmlFor="rg-dis-1" className="text-muted-foreground">Locked option</Label>
                          </div>
                          <div className="flex items-center gap-3">
                            <RadioGroupItem value="dis-2" id="rg-dis-2" />
                            <Label htmlFor="rg-dis-2" className="text-muted-foreground">Other option</Label>
                          </div>
                        </RadioGroup>
                      </div>
                    </div>
                  </PreviewCard>
                </div>
                <CodeBlock>{`<RadioGroup value={value} onValueChange={setValue}>
  <div className="flex items-center gap-3">
    <RadioGroupItem value="option-1" id="r1" variant="primary" />
    <Label htmlFor="r1">Option one</Label>
  </div>
</RadioGroup>`}</CodeBlock>
              </div>
            </div>
          </Section>

          {/* Date Picker */}
          <Section id="date-picker">
            <SectionHeader
              title="Date Picker"
              description="Styled date input with calendar icon"
            />

            <div className="space-y-8">
              {/* Variants */}
              <div>
                <SubsectionHeader title="Variants" />
                <PreviewCard>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Pill (Default)</Label>
                      <DatePicker />
                    </div>
                    <div className="space-y-2">
                      <Label>Rounded</Label>
                      <DatePicker variant="rounded" />
                    </div>
                  </div>
                </PreviewCard>
              </div>

              {/* Sizes */}
              <div>
                <SubsectionHeader title="Sizes" />
                <PreviewCard>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label size="sm">Small</Label>
                      <DatePicker size="sm" />
                    </div>
                    <div className="space-y-2">
                      <Label>Default</Label>
                      <DatePicker />
                    </div>
                    <div className="space-y-2">
                      <Label size="lg">Large</Label>
                      <DatePicker size="lg" />
                    </div>
                  </div>
                </PreviewCard>
              </div>

              <CodeBlock>{`import { DatePicker } from "@/components/ui/date-picker"`}</CodeBlock>
            </div>
          </Section>

          {/* Segmented Control */}
          <Section id="segmented-control">
            <SectionHeader
              title="Segmented Control"
              description="Toggle between options with accent or primary styling"
            />

            <div className="space-y-6">
              <div>
                <SubsectionHeader title="Sizes" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-6 items-center">
                    <div className="space-y-2">
                      <Text size="xs" color="muted">Default</Text>
                      <SegmentedControl
                        options={[
                          { value: 'a', label: 'Option A' },
                          { value: 'b', label: 'Option B' }
                        ]}
                        value="a"
                        onChange={() => {}}
                      />
                    </div>
                    <div className="space-y-2">
                      <Text size="xs" color="muted">Small</Text>
                      <SegmentedControl
                        options={[
                          { value: 'a', label: 'Option A' },
                          { value: 'b', label: 'Option B' }
                        ]}
                        value="a"
                        onChange={() => {}}
                        size="sm"
                      />
                    </div>
                  </div>
                </PreviewCard>
              </div>

              <div>
                <SubsectionHeader title="Multiple Options" />
                <PreviewCard>
                  <SegmentedControl
                    options={[
                      { value: '1', label: '1' },
                      { value: '2', label: '2' },
                      { value: '3', label: '3' },
                      { value: '4', label: '4' }
                    ]}
                    value="2"
                    onChange={() => {}}
                    size="sm"
                  />
                </PreviewCard>
              </div>

              <CodeBlock>{`<SegmentedControl
  options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]}
  value="a"
  onChange={(v) => setValue(v)}
  size="default" // or "sm"
/>`}</CodeBlock>
            </div>
          </Section>

          {/* Cards */}
          <Section id="cards">
            <SectionHeader
              title="Cards"
              description="Elevated surfaces with subtle borders"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Basic Card</CardTitle>
                  <CardDescription>Simple card with content</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-foreground-secondary">Card content using elevated background.</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>With Footer</CardTitle>
                  <CardDescription>Interactive card</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-foreground-secondary">Some descriptive content here.</p>
                </CardContent>
                <CardFooter className="gap-2">
                  <Button variant="outline" size="sm">Cancel</Button>
                  <Button variant="primary" size="sm">Save</Button>
                </CardFooter>
              </Card>

              <Card className="border-accent/30 bg-accent/5">
                <CardHeader>
                  <CardTitle className="text-accent">Accent Card</CardTitle>
                  <CardDescription>Highlighted emphasis</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-foreground-secondary">Special card with accent border.</p>
                </CardContent>
              </Card>

              <Card>
                <Card variant="nested" className="p-4">
                  <CardContent className="p-0">Guild</CardContent>
                </Card>
                <Card variant="nested" className="p-4">
                  <CardContent className="p-0">Raid schedule</CardContent>
                </Card>
                <Card variant="nested" className="p-4">
                  <CardContent className="p-0">Loot rules</CardContent>
                </Card>
              </Card>
            </div>
            <p className="text-xs text-muted-foreground mt-4">
              The <code className="text-accent">nested</code> variant renders a divider instead of a second border and background when a card sits inside another card. Used in Settings and other stacked-content contexts.
            </p>
          </Section>

          {/* Modals */}
          <Section id="modals">
            <SectionHeader
              title="Modals"
              description="Composable modal system with consistent styling"
            />

            <div className="space-y-6">
              {/* Size Preview */}
              <div>
                <SubsectionHeader title="Modal Sizes" description="Click to preview different modal sizes" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-3">
                    {(['sm', 'default', 'lg', 'xl', 'full'] as const).map((size) => (
                      <Button
                        key={size}
                        variant={modalSize === size ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => {
                          setModalSize(size);
                          setDemoModalOpen(true);
                        }}
                      >
                        {size === 'sm' ? 'Small' : size === 'default' ? 'Default' : size === 'lg' ? 'Large' : size === 'xl' ? 'XL' : 'Full'}
                      </Button>
                    ))}
                  </div>
                </PreviewCard>
              </div>

              {/* Components */}
              <div>
                <SubsectionHeader title="Modal Components" />
                <PreviewCard className="bg-background">
                  <div className="space-y-2 text-sm">
                    <p><code className="text-accent">Modal</code> - Root component with backdrop and escape handling</p>
                    <p><code className="text-accent">ModalHeader</code> - Title, description, and close button</p>
                    <p><code className="text-accent">ModalBody</code> - Scrollable content area</p>
                    <p><code className="text-accent">ModalFooter</code> - Action buttons</p>
                  </div>
                </PreviewCard>
              </div>

              {/* Modal Behaviour */}
              <div>
                <SubsectionHeader title="Modal Behaviour" description="What the demo above already proves" />
                <PreviewCard className="bg-background">
                  <div className="space-y-2 text-sm">
                    <p><code className="text-accent">role=&quot;dialog&quot;</code> and <code className="text-accent">aria-modal=&quot;true&quot;</code> are set on the modal root.</p>
                    <p>Its accessible name comes from <code className="text-accent">ModalTitle</code>, wired through context.</p>
                    <p>Focus trap: Tab cannot leave the modal while it is open.</p>
                    <p>Focus returns to the triggering button on close.</p>
                    <p>Everything outside the topmost modal is inert while it is open, so Tab and screen readers cannot reach the page behind it.</p>
                    <p>With prefers-reduced-motion enabled the fade and scale are skipped.</p>
                    <p>Escape closes the topmost modal when several are stacked (the same-zIndex tie-break fixed in commit <code className="text-accent">027129cd</code>).</p>
                  </div>
                  <p className="text-xs text-muted-foreground mt-4">
                    Try it: open a modal, press Tab repeatedly (focus stays inside), then Escape (focus returns to the button you clicked), or turn on Reduce Motion in your OS and reopen it (no fade, no scale).
                  </p>
                </PreviewCard>
              </div>
            </div>

            {/* Demo Modal */}
            <Modal open={demoModalOpen} onClose={() => setDemoModalOpen(false)} size={modalSize}>
              <ModalHeader onClose={() => setDemoModalOpen(false)}>
                <ModalTitle>Demo Modal ({modalSize})</ModalTitle>
                <ModalDescription>This is a demonstration of the modal component</ModalDescription>
              </ModalHeader>
              <ModalBody className="space-y-4">
                <p className="text-foreground-secondary">
                  Modal features:
                </p>
                <ul className="list-disc list-inside text-foreground-secondary space-y-1">
                  <li>Backdrop click to close</li>
                  <li>Escape key to close</li>
                  <li>Body scroll prevention</li>
                  <li>Consistent styling</li>
                </ul>
                <div className="space-y-2">
                  <Label>Example Input</Label>
                  <Input placeholder="Type something..." />
                </div>
              </ModalBody>
              <ModalFooter>
                <Button variant="outline" onClick={() => setDemoModalOpen(false)}>Cancel</Button>
                <Button variant="primary" onClick={() => setDemoModalOpen(false)}>Confirm</Button>
              </ModalFooter>
            </Modal>
          </Section>

          {/* Badges */}
          <Section id="badges">
            <SectionHeader
              title="Badges"
              description="Status indicators and labels"
            />

            <div className="space-y-8">
              {/* Standard */}
              <div>
                <SubsectionHeader title="Standard Badges" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-3">
                    <Badge>Default</Badge>
                    <Badge variant="secondary">Secondary</Badge>
                    <Badge variant="destructive">Destructive</Badge>
                    <Badge variant="outline">Outline</Badge>
                  </div>
                </PreviewCard>
              </div>

              {/* Status Badges */}
              <div>
                <SubsectionHeader title="Submission Status" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-3">
                    <StatusBadge status="approved" />
                    <StatusBadge status="pending" />
                    <StatusBadge status="needs_revision" />
                    <StatusBadge status="rejected" />
                    <StatusBadge status="draft" />
                  </div>
                </PreviewCard>
              </div>

              {/* Attendance Status */}
              <div>
                <SubsectionHeader title="Attendance Status" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-3">
                    <StatusBadge status="attended" />
                    <StatusBadge status="late" />
                    <StatusBadge status="benched" />
                    <StatusBadge status="signed_up" />
                    <StatusBadge status="no_show" />
                    <StatusBadge status="excused" />
                  </div>
                </PreviewCard>
              </div>

              {/* Item Classification */}
              <div>
                <SubsectionHeader title="Item Classification" description="Loot item classification badges with allocation costs" />
                <PreviewCard>
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-3">
                      <ClassificationBadge classification="Reserved" />
                      <ClassificationBadge classification="Limited" />
                      <ClassificationBadge classification="Unlimited" />
                    </div>
                    <div className="flex flex-wrap gap-3 items-center">
                      <Text size="sm" color="muted">Compact:</Text>
                      <ClassificationBadge classification="Reserved" compact />
                      <ClassificationBadge classification="Limited" compact />
                      <ClassificationBadge classification="Unlimited" compact />
                    </div>
                  </div>
                </PreviewCard>
              </div>
            </div>
          </Section>

          {/* ============================================== */}
          {/* FEEDBACK */}
          {/* ============================================== */}

          {/* Loading States */}
          <Section id="loading-states">
            <SectionHeader
              title="Loading States"
              description="One bone, one spinner, one busy button. Every placeholder waits 150ms before it appears, so a fast load shows nothing at all."
            />

            <div className="space-y-8">
              {/* Which one */}
              <div>
                <SubsectionHeader title="Which one to use" description="Pick by what you know about the thing that is coming" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { title: 'Skeleton', when: 'You know the layout: a page, a table, a list of rows, a card.', code: '<Skeleton />, <SkeletonText />' },
                    { title: 'Busy button', when: 'Someone clicked to save, send, award or delete.', code: '<Button loading>' },
                    { title: 'Spinner', when: 'A small action with no button to hold it, like a refresh icon.', code: '<Spinner />' },
                    { title: 'Loading spinner', when: 'The shape is unknown, such as search results from Blizzard.', code: '<LoadingSpinner text="…" />' },
                  ].map((item) => (
                    <Card key={item.title} className="p-4 space-y-2">
                      <Text size="sm" weight="semibold" as="span" className="block">{item.title}</Text>
                      <Text size="sm" color="muted">{item.when}</Text>
                      <code className="block text-xs text-accent">{item.code}</code>
                    </Card>
                  ))}
                </div>
              </div>

              {/* Skeletons */}
              <div>
                <SubsectionHeader
                  title="Skeleton"
                  description="Every bone on a screen shares one light sweep, so the page reads as one surface. With reduced motion the sweep stops."
                />
                <div className="flex justify-end mb-3">
                  <Button variant="outline" size="sm" onClick={() => setSkeletonReplay((n) => n + 1)}>
                    Replay
                  </Button>
                </div>
                <div key={skeletonReplay} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3 block">Text lines match the text they stand in for</Text>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-lg font-semibold">Thunderfury</p>
                        <p className="text-sm text-foreground-muted">Molten Core, Garr</p>
                        <p className="text-base">Next in line: Aldric, 92.4</p>
                      </div>
                      <div>
                        <SkeletonText className="text-lg w-28" />
                        <SkeletonText className="text-sm w-32" />
                        <SkeletonText className="text-base w-40" />
                      </div>
                    </div>
                  </PreviewCard>
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3 block">A row, the way a list loads</Text>
                    <div className="space-y-3">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="flex items-center gap-3">
                          <Skeleton className="h-10 w-10 rounded-full" />
                          <div className="flex-1">
                            <SkeletonText className="text-base" lineClassName="w-2/5" />
                            <SkeletonText className="text-sm" lineClassName="w-1/4" />
                          </div>
                          <Skeleton className="h-9 w-20 rounded-pill-sm" />
                        </div>
                      ))}
                    </div>
                  </PreviewCard>
                </div>
              </div>

              {/* Handoff */}
              <div>
                <SubsectionHeader
                  title="Nothing moves when the data arrives"
                  description="A route's loading.tsx and the page's own loading branch render the same skeleton, and the real title stays in place. Toggle it to check the handoff."
                />
                <PreviewCard>
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <Heading level={3}>Next in line</Heading>
                    <Button variant="outline" size="sm" onClick={() => setHandoffLoaded((v) => !v)}>
                      {handoffLoaded ? 'Show loading' : 'Show loaded'}
                    </Button>
                  </div>
                  {handoffLoaded ? (
                    <div className="space-y-3">
                      {[
                        { item: 'Cenarion Vestments', who: 'Aldric', score: '92.4' },
                        { item: 'Onslaught Girdle', who: 'Brannoc', score: '88.1' },
                        { item: 'Choker of Enlightenment', who: 'Mirelle', score: '84.0' },
                      ].map((row) => (
                        <div key={row.item} className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-muted shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-base truncate">{row.item}</p>
                            <p className="text-sm text-foreground-muted">{row.who}</p>
                          </div>
                          <span className="tabular-nums text-base font-semibold">{row.score}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <LoadingRegion label="Loading next in line" className="space-y-3">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="flex items-center gap-3">
                          <Skeleton className="h-10 w-10 rounded-full" />
                          <div className="flex-1">
                            <SkeletonText className="text-base" lineClassName="w-1/2" />
                            <SkeletonText className="text-sm" lineClassName="w-1/4" />
                          </div>
                          <SkeletonText className="text-base w-10" />
                        </div>
                      ))}
                    </LoadingRegion>
                  )}
                </PreviewCard>
              </div>

              {/* Button Loading */}
              <div>
                <SubsectionHeader
                  title="Busy button"
                  description="The button keeps its colour and width and swaps its label for a spinner. Screen readers still hear the label, marked busy. Only the button that started the action is busy; the others are disabled."
                />
                <PreviewCard>
                  <div className="flex flex-wrap gap-4 items-center">
                    <Button variant="primary" loading>Save changes</Button>
                    <Button variant="outline" loading>Refresh</Button>
                    <Button variant="destructive" loading>Remove award</Button>
                    <Button variant="primary" loading loadingText="Importing raids…">Import</Button>
                    <Button variant="outline" size="sm" loading>Small</Button>
                  </div>
                  <div className="flex flex-wrap gap-4 items-center mt-6 pt-6 border-t border-border">
                    <Button
                      variant="primary"
                      loading={demoSaving}
                      onClick={() => {
                        setDemoSaving(true);
                        setTimeout(() => setDemoSaving(false), 1500);
                      }}
                    >
                      Record loot
                    </Button>
                    <Button variant="outline" disabled={demoSaving}>Cancel</Button>
                    <Text size="sm" color="muted">Click to see one action run</Text>
                  </div>
                  <CodeBlock>{'<Button loading={saving}>Record loot</Button>'}</CodeBlock>
                </PreviewCard>
              </div>

              {/* Spinners */}
              <div>
                <SubsectionHeader
                  title="Spinner"
                  description="A thin ring in the current text colour. With reduced motion it turns at half speed rather than freezing."
                />
                <PreviewCard>
                  <div className="flex items-end gap-8">
                    {[
                      { size: 'xs' as const, label: 'xs (12px)' },
                      { size: 'sm' as const, label: 'sm (14px)' },
                      { size: 'default' as const, label: 'default (16px)' },
                      { size: 'lg' as const, label: 'lg (20px)' },
                      { size: 'xl' as const, label: 'xl (24px)' },
                    ].map((item) => (
                      <div key={item.size} className="flex flex-col items-center gap-2">
                        <Spinner size={item.size} />
                        <span className="text-xs text-muted-foreground">{item.label}</span>
                      </div>
                    ))}
                  </div>
                </PreviewCard>
              </div>

              {/* LoadingSpinner */}
              <div>
                <SubsectionHeader
                  title="Loading spinner"
                  description="For a region whose shape is unknown. Name what is loading; screen readers hear it."
                />
                <PreviewCard>
                  <div key={skeletonReplay} className="flex flex-wrap items-end gap-12">
                    <LoadingSpinner size="sm" />
                    <LoadingSpinner text="Searching Blizzard…" />
                    <LoadingSpinner size="lg" text="Opening your guild…" />
                  </div>
                </PreviewCard>
              </div>

              {/* Rules */}
              <div>
                <SubsectionHeader title="Rules" />
                <PreviewCard>
                  <ul className="space-y-2 text-base text-foreground-secondary list-disc pl-5">
                    <li>Every route has a loading.tsx shaped like its page, wrapped in LoadingRegion with a label that names the page.</li>
                    <li>Failed is not empty. A failed load gets an error and a retry, never a skeleton that stays or a &ldquo;none yet&rdquo;.</li>
                    <li>No pulsing or hand-spun animations, no hand-built grey boxes and no &ldquo;Loading&rdquo; text standing in for the page. Use the primitives.</li>
                    <li>In-progress words use the ellipsis character and a specific verb: &ldquo;Saving…&rdquo;, &ldquo;Removing award…&rdquo;.</li>
                  </ul>
                </PreviewCard>
              </div>
            </div>
          </Section>

          {/* Empty States */}
          <Section id="empty-states">
            <SectionHeader
              title="Empty States"
              description="Consistent messaging for empty data and no results"
            />

            <div className="space-y-8">
              {/* Sizes */}
              <div>
                <SubsectionHeader title="Size Variants" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    { size: 'compact' as const, label: 'compact' },
                    { size: 'default' as const, label: 'default' },
                    { size: 'lg' as const, label: 'lg' },
                  ].map((item) => (
                    <div key={item.size} className="border border-border rounded-xl overflow-hidden">
                      <div className="p-2 bg-background-subtle text-xs text-muted-foreground text-center border-b border-border">
                        {item.label}
                      </div>
                      <EmptyState
                        icon={ScrollIcon}
                        title="No items"
                        description="Items will appear here"
                        size={item.size}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Card Variant */}
              <div>
                <SubsectionHeader title="Card Variant" />
                <EmptyState
                  icon={CheckmarkCircle01Icon}
                  title="All caught up"
                  description="No pending items to review"
                  size="lg"
                  variant="card"
                />
              </div>

              {/* With Action */}
              <div>
                <SubsectionHeader title="With Action Button" />
                <EmptyState
                  icon={Add01Icon}
                  title="No characters yet"
                  description="Create your first character to get started"
                  action={{
                    label: "Create Character",
                    onClick: () => {},
                    variant: "primary"
                  }}
                  variant="card"
                />
              </div>
            </div>
          </Section>

          {/* Toasts & Alerts */}
          <Section id="toasts">
            <SectionHeader
              title="Toast & Alerts"
              description="Feedback messages for user actions"
            />

            <div className="space-y-8">
              {/* Toast */}
              <div>
                <SubsectionHeader title="Toast Notifications" description="Global messages that auto-dismiss" />
                <PreviewCard>
                  <div className="flex flex-wrap gap-3">
                    <Button variant="success" size="sm" onClick={() => showNotification('success', 'Changes saved')}>
                      Success
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => showNotification('error', 'Couldn\'t save changes. Try again.')}>
                      Error
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => showNotification('warning', 'Session expiring soon')}>
                      Warning
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => showNotification('info', 'New features available')}>
                      Info
                    </Button>
                  </div>
                </PreviewCard>
              </div>

              {/* Inline Alerts */}
              <div>
                <SubsectionHeader title="Inline Alerts" description="Persistent messages within the page" />
                <div className="space-y-3">
                  <Alert variant="success">
                    <AlertDescription>Your loot list has been submitted for review.</AlertDescription>
                  </Alert>
                  <Alert variant="destructive">
                    <AlertDescription>Couldn&apos;t save changes. Check your connection and try again.</AlertDescription>
                  </Alert>
                  <Alert variant="warning">
                    <AlertDescription>This action cannot be undone.</AlertDescription>
                  </Alert>
                  <Alert variant="info">
                    <AlertDescription>Tip: Drag items to reorder your priority list.</AlertDescription>
                  </Alert>
                </div>
              </div>

              {/* Usage */}
              <PreviewCard className="bg-background">
                <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-4">Usage</Text>
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="font-medium mb-1">Toast (temporary):</p>
                    <code className="text-accent text-xs">{"showNotification('success', 'Saved')"}</code>
                  </div>
                  <div>
                    <p className="font-medium mb-1">Alert (persistent):</p>
                    <code className="text-accent text-xs">{'<Alert variant="success">Message</Alert>'}</code>
                  </div>
                </div>
              </PreviewCard>
            </div>
          </Section>

          {/* Tooltips */}
          <Section id="tooltips">
            <SectionHeader
              title="Tooltips"
              description="Short explanations for labels, metrics, and form fields"
            />

            <div className="space-y-8">
              <div>
                <SubsectionHeader title="InfoTooltip" description="Small info icon that reveals a short explanation on hover, keyboard focus or tap. Escape or a tap elsewhere closes it. Subtle opacity fade only, no slide or scale." />
                <PreviewCard>
                  <div className="flex flex-col gap-5">
                    <p className="text-foreground-secondary inline-flex items-center gap-1">
                      Attendance credit <InfoTooltip content="Points earned from attending raids within the rolling window. Contributes directly to your Loot Score." iconSize={12} />
                    </p>
                    <p className="text-foreground-secondary inline-flex items-center gap-1">
                      Role modifier <InfoTooltip content="Guild-configured modifier based on your role. Most members have 0." iconSize={12} />
                    </p>
                    <div className="inline-flex items-center gap-1">
                      <Label className="mb-0">Tracked raids</Label>
                      <InfoTooltip content="Total raids logged within the rolling attendance window. Your attendance rate is based on how many of these you attended." iconSize={12} />
                    </div>
                  </div>
                </PreviewCard>
              </div>

              <div>
                <SubsectionHeader title="Sizing" description="iconSize controls the info circle. 11-12px next to dense table headers or labels, 14px (default) for standalone use." />
                <PreviewCard>
                  <div className="flex items-end gap-6">
                    <div className="inline-flex items-center gap-1">
                      <span className="text-12 text-foreground-muted">Table header</span>
                      <InfoTooltip content="Used inline with 11-12px label text." iconSize={11} />
                    </div>
                    <div className="inline-flex items-center gap-1">
                      <span className="text-sm text-foreground-secondary">Form label</span>
                      <InfoTooltip content="Used next to 12-14px form labels." iconSize={12} />
                    </div>
                    <div className="inline-flex items-center gap-1">
                      <span className="text-base text-foreground">Standalone</span>
                      <InfoTooltip content="Default 14px when no iconSize is provided." />
                    </div>
                  </div>
                </PreviewCard>
              </div>

              <PreviewCard className="bg-background">
                <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-4">Usage</Text>
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="font-medium mb-1">Inline with a label:</p>
                    <code className="text-accent text-xs">{'<span className="inline-flex items-center gap-1">Label <InfoTooltip content="..." iconSize={12} /></span>'}</code>
                  </div>
                  <div>
                    <p className="font-medium mb-1">Guidelines:</p>
                    <ul className="list-disc list-inside text-foreground-secondary space-y-1">
                      <li>One short sentence per tooltip. If it needs two, it probably belongs in the page.</li>
                      <li>Wrap label + tooltip in <code className="text-accent text-xs">inline-flex items-center gap-1</code> so the icon stays on the same line.</li>
                      <li>Put it beside a <code className="text-accent text-xs">Label</code>, never inside one. The icon is a button, and a label clicks the button it wraps.</li>
                      <li>Don&apos;t use for primary content. Tooltips are for explanation, not navigation or actions.</li>
                    </ul>
                  </div>
                </div>
              </PreviewCard>
            </div>
          </Section>

          {/* ============================================== */}
          {/* POLISH */}
          {/* ============================================== */}

          {/* Text Wrapping */}
          <Section id="text-wrapping">
            <SectionHeader
              title="Text Wrapping"
              description="Balanced headings and orphan-free body text"
            />

            <div className="space-y-8">
              <div>
                <SubsectionHeader title="text-balance on Headings" description="Built into the Heading component. Distributes text evenly across lines." />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">With text-balance</Text>
                    <h3 className="text-2xl font-semibold text-foreground text-balance max-w-[280px]">
                      A longer heading that wraps across multiple lines evenly
                    </h3>
                  </PreviewCard>
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Without text-balance</Text>
                    <h3 className="text-2xl font-semibold text-foreground max-w-[280px]" style={{ textWrap: 'wrap' } as React.CSSProperties}>
                      A longer heading that wraps across multiple lines evenly
                    </h3>
                  </PreviewCard>
                </div>
              </div>

              <div>
                <SubsectionHeader title="text-pretty on Body Text" description="Built into the Text component. Prevents single-word last lines." />
                <PreviewCard className="max-w-md">
                  <Text className="text-pretty">
                    This paragraph uses text-pretty to avoid orphaned words on the last line. The browser adjusts line breaks throughout so the final line never has just one lonely word.
                  </Text>
                </PreviewCard>
              </div>

              <PreviewCard className="bg-background">
                <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-4">Rules</Text>
                <div className="space-y-2 text-sm">
                  <p><code className="text-accent">text-balance</code> on headings (h1-h6). Auto-applied by <code className="text-accent">{"<Heading>"}</code>.</p>
                  <p><code className="text-accent">text-pretty</code> on body text. Auto-applied by <code className="text-accent">{"<Text>"}</code>.</p>
                  <p>Add manually to raw heading/paragraph tags outside the Typography system.</p>
                </div>
              </PreviewCard>
            </div>
          </Section>

          {/* Tabular Numbers */}
          <Section id="tabular-numbers">
            <SectionHeader
              title="Tabular Numbers"
              description="Equal-width digits prevent layout shift when values change"
            />

            <div className="space-y-8">
              <div>
                <SubsectionHeader title="Comparison" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">With tabular-nums</Text>
                    <div className="space-y-1 tabular-nums text-lg font-semibold text-foreground">
                      <p>1,111.10</p>
                      <p>8,888.80</p>
                      <p>3,142.50</p>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">Digits align vertically</p>
                  </PreviewCard>
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Without tabular-nums</Text>
                    <div className="space-y-1 text-lg font-semibold text-foreground" style={{ fontVariantNumeric: 'proportional-nums' }}>
                      <p>1,111.10</p>
                      <p>8,888.80</p>
                      <p>3,142.50</p>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">Digits shift as values change</p>
                  </PreviewCard>
                </div>
              </div>

              <PreviewCard className="bg-background">
                <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-4">When to use</Text>
                <div className="space-y-2 text-sm">
                  <p>Scores, attendance points, rankings, loot scores, BLP values, percentages.</p>
                  <p>Applied globally to <code className="text-accent">td</code>, <code className="text-accent">th</code>, and <code className="text-accent">.tabular-nums</code>.</p>
                  <p>Add <code className="text-accent">tabular-nums</code> class to other numeric displays.</p>
                  <p>Elements carrying <code className="text-accent">.tabular-nums</code> also render digits in Figtree (<code className="text-accent">--font-tabular</code>), a screened tabular-capable face chosen for zero glyph-advance jitter across weights. <code className="text-accent">td</code>/<code className="text-accent">th</code> alignment alone does not pick up Figtree; only sites with the explicit <code className="text-accent">.tabular-nums</code> class do.</p>
                </div>
              </PreviewCard>
            </div>
          </Section>

          {/* Transitions */}
          <Section id="transitions">
            <SectionHeader
              title="Transitions"
              description="Always specify exact transition properties"
            />

            <PreviewCard>
              <div className="space-y-6">
                <div>
                  <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Correct</Text>
                  <div className="space-y-2 text-sm">
                    <p><code className="text-success">transition-colors</code> for background, text, border color changes</p>
                    <p><code className="text-success">transition-opacity</code> for opacity changes</p>
                    <p><code className="text-success">transition-transform</code> for rotate, scale, translate</p>
                    <p><code className="text-success">transition-[opacity,transform]</code> for multiple specific properties</p>
                  </div>
                </div>
                <div>
                  <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Never use</Text>
                  <div className="space-y-2 text-sm">
                    <p><code className="text-destructive">transition</code> (bare) maps to <code className="text-muted-foreground">transition-property: all</code></p>
                    <p><code className="text-destructive">transition-all</code> forces the browser to watch every property</p>
                  </div>
                </div>
              </div>
            </PreviewCard>
          </Section>

          {/* Image Outlines */}
          <Section id="image-outlines">
            <SectionHeader
              title="Image Outlines"
              description="Subtle inset outline for consistent edge definition on any background"
            />

            <div className="space-y-8">
              <div>
                <SubsectionHeader title="Comparison" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">With outline</Text>
                    <div className="flex gap-4">
                      <img
                        src="https://wow.zamimg.com/images/wow/icons/large/inv_helmet_53.jpg"
                        alt=""
                        width={56}
                        height={56}
                        className="rounded-md outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                      />
                      <img
                        src="https://wow.zamimg.com/images/wow/icons/large/inv_elemental_mote_nether.jpg"
                        alt=""
                        width={56}
                        height={56}
                        className="rounded-md outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                      />
                    </div>
                  </PreviewCard>
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Without outline</Text>
                    <div className="flex gap-4">
                      <img
                        src="https://wow.zamimg.com/images/wow/icons/large/inv_helmet_53.jpg"
                        alt=""
                        width={56}
                        height={56}
                        className="rounded-md"
                      />
                      <img
                        src="https://wow.zamimg.com/images/wow/icons/large/inv_elemental_mote_nether.jpg"
                        alt=""
                        width={56}
                        height={56}
                        className="rounded-md"
                      />
                    </div>
                  </PreviewCard>
                </div>
              </div>

              <PreviewCard className="bg-background">
                <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-4">Usage</Text>
                <div className="space-y-2 text-sm">
                  <p>Apply to all rendered images (item icons, avatars, guild crests).</p>
                  <code className="text-accent block text-xs">outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10</code>
                  <p className="text-muted-foreground">Use <code className="text-accent">outline-black/10</code> and <code className="text-accent">outline-white/10</code> only. Never tinted neutrals (slate, zinc).</p>
                </div>
              </PreviewCard>
            </div>
          </Section>

          {/* Concentric Radius */}
          <Section id="concentric-radius">
            <SectionHeader
              title="Concentric Border Radius"
              description="Outer radius = inner radius + padding between them"
            />

            <div className="space-y-8">
              <div>
                <SubsectionHeader title="Comparison" />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Correct: concentric</Text>
                    <div className="bg-accent/20 rounded-2xl p-2">
                      <div className="bg-accent/20 rounded-lg p-4 text-center">
                        <span className="text-sm text-foreground-secondary">outer 16px, padding 8px, inner 8px</span>
                      </div>
                    </div>
                    <p className="text-xs text-success mt-2">16 = 8 + 8</p>
                  </PreviewCard>
                  <PreviewCard>
                    <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-3">Wrong: same radius</Text>
                    <div className="bg-destructive/20 rounded-xl p-2">
                      <div className="bg-destructive/20 rounded-xl p-4 text-center">
                        <span className="text-sm text-foreground-secondary">outer 16px, padding 8px, inner 16px</span>
                      </div>
                    </div>
                    <p className="text-xs text-destructive mt-2">Corners don&apos;t follow the same center point</p>
                  </PreviewCard>
                </div>
              </div>

              <PreviewCard className="bg-background">
                <Text size="sm" weight="semibold" color="secondary" as="span" className="mb-4">Formula</Text>
                <div className="space-y-2 text-sm">
                  <p className="font-medium">outerRadius = innerRadius + padding</p>
                  <div className="space-y-1 text-muted-foreground">
                    <p><code className="text-accent">rounded-2xl</code> (16px) + <code className="text-accent">p-2</code> (8px) = <code className="text-accent">rounded-lg</code> (8px) inner</p>
                    <p><code className="text-accent">rounded-xl</code> (16px) + <code className="text-accent">p-3</code> (12px) = <code className="text-accent">rounded-sm</code> (4px) inner</p>
                    <p><code className="text-accent">rounded-xl</code> (16px) + <code className="text-accent">p-6</code> (24px+) = treat as separate surfaces</p>
                  </div>
                </div>
              </PreviewCard>
            </div>
          </Section>

          {/* ============================================== */}
          {/* PATTERNS */}
          {/* ============================================== */}

          {/* Navigation */}
          <Section id="navigation">
            <SectionHeader
              title="Navigation"
              description="Active state uses orange accent with subtle background"
            />

            <PreviewCard className="max-w-xs">
              <div className="bg-background-subtle p-4 rounded-lg space-y-2">
                <div className="nav-item-active flex items-center gap-3 px-3.5 py-2.5 rounded-full">
                  <HugeiconsIcon icon={DashboardSquare02Icon} size={20} />
                  <span className="text-base font-medium">Overview</span>
                </div>
                <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-full text-foreground hover:bg-background-elevated transition-colors cursor-pointer">
                  <HugeiconsIcon icon={GoogleSheetIcon} size={20} />
                  <span className="text-base font-medium">Master Sheet</span>
                </div>
                <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-full text-foreground hover:bg-background-elevated transition-colors cursor-pointer">
                  <HugeiconsIcon icon={Task01Icon} size={20} />
                  <span className="text-base font-medium">Loot Lists</span>
                </div>
              </div>
            </PreviewCard>
          </Section>

          {/* Selector Cards */}
          <Section id="selector-cards">
            <SectionHeader
              title="Selector Cards"
              description="Guild and character selector pattern from Figma"
            />

            <PreviewCard className="max-w-xs">
              <div className="bg-background-subtle p-4 rounded-lg space-y-3">
                <div>
                  <Text size="sm" weight="semibold" color="secondary" className="px-3 mb-1">Current Guild</Text>
                  <div className="card-gradient flex items-center gap-3 px-3.5 py-2 cursor-pointer hover:border-border-strong transition-colors">
                    <div className="w-5 h-5 rounded bg-foreground-muted" />
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-medium text-foreground truncate">Big Yikes</p>
                      <p className="text-xs text-foreground-secondary">Pagle - Alliance</p>
                    </div>
                    <HugeiconsIcon icon={ArrowDown01Icon} size={20} className="text-foreground-secondary" />
                  </div>
                </div>

                <div>
                  <Text size="sm" weight="semibold" color="secondary" className="px-3 mb-1">Character</Text>
                  <div className="card-gradient flex items-center gap-3 px-3.5 py-2 cursor-pointer hover:border-border-strong transition-colors">
                    <div className="w-5 h-5 rounded-full bg-class-warrior" />
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-medium text-class-warrior truncate">Zevinall</p>
                      <p className="text-xs text-foreground-secondary">Protection Warrior</p>
                    </div>
                    <HugeiconsIcon icon={ArrowDown01Icon} size={20} className="text-foreground-secondary" />
                  </div>
                </div>
              </div>
            </PreviewCard>
          </Section>

          {/* WoW Class Colors */}
          <Section id="wow-classes">
            <SectionHeader
              title="WoW Class Colors"
              description="Character name colors by class"
            />

            <PreviewCard>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {[
                  { name: 'Warrior', class: 'warrior' },
                  { name: 'Paladin', class: 'paladin' },
                  { name: 'Hunter', class: 'hunter' },
                  { name: 'Rogue', class: 'rogue' },
                  { name: 'Priest', class: 'priest' },
                  { name: 'Death Knight', class: 'deathknight' },
                  { name: 'Shaman', class: 'shaman' },
                  { name: 'Mage', class: 'mage' },
                  { name: 'Warlock', class: 'warlock' },
                  { name: 'Druid', class: 'druid' },
                ].map((item) => (
                  <div key={item.class} className="flex items-center gap-2">
                    <div className={`w-4 h-4 rounded-full bg-class-${item.class} ${item.class === 'priest' ? 'border border-border' : ''}`} />
                    <span className={`text-class-${item.class} text-sm`}>{item.name}</span>
                  </div>
                ))}
              </div>
            </PreviewCard>
          </Section>

          {/* Footer */}
          <footer className="pt-8 border-t border-border">
            <p className="text-muted-foreground text-sm">
              LootList+ Design System - Poppins font - HugeIcons (Standard Stroke) - Dark-first with light mode
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
