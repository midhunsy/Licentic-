import PasswordRules from "@/components/PasswordRules";
import { passwordOk } from "@/lib/passwordPolicy";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Lock } from 'lucide-react';
import { toast } from 'react-toastify';
import API from '@/api/axiosInstance';
import { useAuth } from '@/context/AuthContext';

export default function ChangePassword() {
  const navigate = useNavigate();
  const { user, token, login } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const forced = !!user?.mustChangePassword;

  const handleChange = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!passwordOk(form.newPassword, user || {})) {
      setError('Choose a new password that meets all the rules');
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      // Changing the password signs out other sessions and returns a fresh token for this one
      const { data } = await API.post('/api/auth/change-password', form);
      // Clear the flag locally so the forced redirect stops
      login({ ...user, mustChangePassword: false, isDefaultPassword: false }, data.token || token);
      toast.success('Password changed successfully');
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.errors?.[0] || 'Could not change password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-blue-600" />
            <CardTitle>Change password</CardTitle>
          </div>
          <CardDescription>
            {forced
              ? 'Your account was created with a temporary password. Choose your own to continue.'
              : 'Enter your current password and a new one.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <div className="bg-red-50 text-red-600 px-3 py-2 rounded-md text-sm">{error}</div>}
            <div className="space-y-1">
              <Label htmlFor="currentPassword">Current password</Label>
              <Input id="currentPassword" type="password" autoComplete="current-password" required
                value={form.currentPassword} onChange={handleChange('currentPassword')} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="newPassword">New password</Label>
              <Input id="newPassword" type="password" autoComplete="new-password" required
                value={form.newPassword} onChange={handleChange('newPassword')} />
              <PasswordRules password={form.newPassword} email={user?.email} name={user?.name} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirmPassword">Confirm new password</Label>
              <Input id="confirmPassword" type="password" autoComplete="new-password" required
                value={form.confirmPassword} onChange={handleChange('confirmPassword')} />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Saving…' : 'Change password'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
