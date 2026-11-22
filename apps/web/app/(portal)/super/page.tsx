import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Globe, ShieldCheck, PowerIcon } from "lucide-react";

export default function SuperAdminDashboardPage() {
    return (
        <div className="space-y-8">
            <div>
                <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">GenAlpha OMR Mission Control</h1>
                <p className="text-muted-foreground">Global overview of all registered schools on the platform.</p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Registered Schools</CardTitle>
                        <div className="p-2 bg-primary/10 rounded-full">
                            <Globe className="h-4 w-4 text-primary" />
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">42</div>
                        <p className="text-xs text-muted-foreground">+5 this week</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Active Tenants</CardTitle>
                        <div className="p-2 bg-emerald-500/10 rounded-full">
                            <ShieldCheck className="h-4 w-4 text-emerald-500" />
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-emerald-600">38</div>
                        <p className="text-xs text-muted-foreground">Fully operational</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Suspended</CardTitle>
                        <div className="p-2 bg-rose-500/10 rounded-full">
                            <PowerIcon className="h-4 w-4 text-rose-500" />
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-rose-600">4</div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>School Tenants</CardTitle>
                    <CardDescription>Manage and inspect subdomains globally.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>School Name</TableHead>
                                <TableHead>Subdomain</TableHead>
                                <TableHead>Plan</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            <TableRow>
                                <TableCell className="font-medium">Springfield High</TableCell>
                                <TableCell className="text-blue-500">springfield.{process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com"}</TableCell>
                                <TableCell>Phase 1 Free</TableCell>
                                <TableCell>
                                    <div className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-800">
                                        Active
                                    </div>
                                </TableCell>
                                <TableCell className="text-right space-x-2">
                                    <Button variant="outline" size="sm">Inspect</Button>
                                    <Button variant="destructive" size="sm">Suspend</Button>
                                </TableCell>
                            </TableRow>
                            <TableRow>
                                <TableCell className="font-medium">Acme Academy</TableCell>
                                <TableCell className="text-blue-500">acme.{process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com"}</TableCell>
                                <TableCell>Phase 1 Free</TableCell>
                                <TableCell>
                                    <div className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold bg-rose-100 text-rose-800">
                                        Suspended
                                    </div>
                                </TableCell>
                                <TableCell className="text-right space-x-2">
                                    <Button variant="outline" size="sm">Inspect</Button>
                                    <Button variant="outline" className="text-emerald-600" size="sm">Activate</Button>
                                </TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
