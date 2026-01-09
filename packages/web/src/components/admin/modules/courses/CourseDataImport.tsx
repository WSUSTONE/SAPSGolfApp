import React, { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  Alert,
  LinearProgress,
  FormControlLabel,
  Switch,
  Divider,
  List,
  ListItem,
  ListItemText,
  Chip
} from '@mui/material';
import { Upload, Download, Info } from '@mui/icons-material';
import { CourseDataImportService, CourseDataImportResult } from '@saps-golf/shared/services/courseDataImportService';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface CourseDataImportProps {
  onImportComplete?: (result: CourseDataImportResult) => void;
}

export const CourseDataImport: React.FC<CourseDataImportProps> = ({ onImportComplete }) => {
  const supabase = useSupabase();
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvContent, setCsvContent] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<CourseDataImportResult | null>(null);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [previewData, setPreviewData] = useState<any[]>([]);

  const importService = new CourseDataImportService(supabase);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && (file.type === 'text/csv' || file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
      setCsvFile(file);
      setResult(null);
      
      const reader = new FileReader();
      
      if (file.type === 'text/csv' || file.name.endsWith('.csv')) {
        // Handle CSV files
        reader.onload = (e) => {
          const content = e.target?.result as string;
          setCsvContent(content);
          
          // Generate preview
          try {
            const parsed = importService.parseCourseDataCSV(content);
            setPreviewData(parsed.slice(0, 5)); // Show first 5 rows
          } catch (error) {
            console.error('Error parsing CSV for preview:', error);
            setPreviewData([]);
          }
        };
        reader.readAsText(file);
      } else if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        // Handle Excel files
        reader.onload = (e) => {
          const arrayBuffer = e.target?.result as ArrayBuffer;
          
          // Generate preview
          try {
            const parsed = importService.parseCourseDataExcel(arrayBuffer);
            setPreviewData(parsed.slice(0, 5)); // Show first 5 rows
            
            // Convert to CSV format for import
            const csvHeaders = 'course_name,tee_name,front_nine_rating,front_nine_slope,back_nine_rating,back_nine_slope,eighteen_hole_rating,eighteen_hole_slope,par_front,par_back,par_total';
            const csvRows = parsed.map(row => 
              `${row.course_name},${row.tee_name},${row.front_nine_rating},${row.front_nine_slope},${row.back_nine_rating},${row.back_nine_slope},${row.eighteen_hole_rating},${row.eighteen_hole_slope},${row.par_front},${row.par_back},${row.par_total}`
            );
            setCsvContent([csvHeaders, ...csvRows].join('\n'));
          } catch (error) {
            console.error('Error parsing Excel for preview:', error);
            setPreviewData([]);
            alert('Excel parsing requires additional setup. Please convert to CSV format or contact admin.');
          }
        };
        reader.readAsArrayBuffer(file);
      }
    } else {
      alert('Please select a valid CSV or Excel file (.csv, .xlsx, .xls)');
    }
  };

  const handleImport = async () => {
    if (!csvContent) {
      alert('Please select a CSV file first');
      return;
    }

    setImporting(true);
    setResult(null);

    try {
      const importResult = await importService.importCourseData(csvContent, overwriteExisting);
      setResult(importResult);
      onImportComplete?.(importResult);
    } catch (error) {
      setResult({
        success: false,
        message: `Import failed: ${error}`,
        imported_records: 0,
        updated_records: 0,
        errors: [String(error)]
      });
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    const template = `course_name,tee_name,front_nine_rating,front_nine_slope,back_nine_rating,back_nine_slope,eighteen_hole_rating,eighteen_hole_slope,par_front,par_back,par_total
Heron Lakes Blue,Blue,35.2,125,36.8,130,72.0,127,36,36,72
Heron Lakes Blue,White,33.8,120,35.4,125,69.2,122,36,36,72
Heron Lakes Green,Blue,34.6,120,35.9,125,70.5,122,36,36,72
Heron Lakes Green,White,33.2,115,34.5,120,67.7,117,36,36,72`;

    const blob = new Blob([template], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'course_data_template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Import Detailed Course Data
        </Typography>
        
        <Typography variant="body2" color="text.secondary" paragraph>
          Import detailed slope and rating data for front 9 and back 9 holes. This data will be used for accurate handicap calculations in 9-hole matches.
        </Typography>

        {/* Template Download */}
        <Box mb={3}>
          <Button
            startIcon={<Download />}
            onClick={downloadTemplate}
            variant="outlined"
            size="small"
          >
          </Button>
        </Box>

        <Divider sx={{ my: 2 }} />

        /* File Upload */
        <Box mb={3}>
          <input
            accept=".csv,.xlsx,.xls"
            style={{ display: 'none' }}
            id="csv-file-input"
            type="file"
            onChange={handleFileSelect}
          />
          <label htmlFor="csv-file-input">
            <Button
              variant="outlined"
              component="span"
              startIcon={<Upload />}
              disabled={importing}
            >
              Select CSV or Excel File (.csv, .xlsx, .xls)
            </Button>
          </label>
          
          {csvFile && (
            <Typography variant="body2" sx={{ mt: 1 }}>
              Selected: {csvFile.name}
            </Typography>
          )}
        </Box>

        {/* Options */}
        <Box mb={3}>
          <FormControlLabel
            control={
              <Switch
                checked={overwriteExisting}
                onChange={(e) => setOverwriteExisting(e.target.checked)}
                disabled={importing}
              />
            }
            label="Overwrite existing tee data"
          />
        </Box>

        {/* Preview */}
        {previewData.length > 0 && (
          <Box mb={3}>
            <Typography variant="subtitle2" gutterBottom>
              Preview (first 5 rows):
            </Typography>
            <List dense>
              {previewData.map((row, index) => (
                <ListItem key={index} divider>
                  <ListItemText
                    primary={`${row.course_name} - ${row.tee_name} Tees`}
                    secondary={
                      <Box>
                        <Chip label={row.tee_name} size="small" sx={{ mr: 1 }} />
                        <Typography variant="caption">
                          Front: {row.front_nine_rating}/{row.front_nine_slope} | 
                          Back: {row.back_nine_rating}/{row.back_nine_slope} | 
                          18H: {row.eighteen_hole_rating}/{row.eighteen_hole_slope}
                        </Typography>
                      </Box>
                    }
                  />
                </ListItem>
              ))}
            </List>
          </Box>
        )}

        {/* Import Button */}
        <Box mb={3}>
          <Button
            variant="contained"
            onClick={handleImport}
            disabled={!csvFile || importing}
            startIcon={<Upload />}
          >
            {importing ? 'Importing...' : 'Import Course Data'}
          </Button>
        </Box>

        {/* Progress */}
        {importing && <LinearProgress sx={{ mb: 2 }} />}

        {/* Results */}
        {result && (
          <Box>
            <Alert severity={result.success ? 'success' : 'error'} sx={{ mb: 2 }}>
              {result.message}
            </Alert>
            
            {(result.imported_records > 0 || result.updated_records > 0) && (
              <Box mb={2}>
                <Typography variant="body2">
                  <strong>Summary:</strong>
                </Typography>
                <Typography variant="body2">
                  • {result.imported_records} new tee records created
                </Typography>
                <Typography variant="body2">
                  • {result.updated_records} existing tee records updated
                </Typography>
              </Box>
            )}

            {result.errors.length > 0 && (
              <Box>
                <Typography variant="body2" color="error" gutterBottom>
                  <strong>Errors:</strong>
                </Typography>
                <List dense>
                  {result.errors.map((error, index) => (
                    <ListItem key={index}>
                      <ListItemText
                        primary={error}
                        primaryTypographyProps={{ variant: 'body2', color: 'error' }}
                      />
                    </ListItem>
                  ))}
                </List>
              </Box>
            )}
          </Box>
        )}

        {/* Help Information */}
        <Box mt={3} p={2} bgcolor="grey.50" borderRadius={1}>
          <Typography variant="subtitle2" gutterBottom>
            <Info fontSize="small" sx={{ mr: 1, verticalAlign: 'middle' }} />
            CSV Format Requirements:
          </Typography>
          <Typography variant="body2" component="div">
            <strong>Required columns:</strong>
            <ul style={{ margin: '8px 0', paddingLeft: '20px' }}>
              <li>course_name - Name of the golf course</li>
              <li>tee_name - Name/color of the tee (Blue, White, Red, etc.)</li>
              <li>front_nine_rating - Course rating for front 9</li>
              <li>front_nine_slope - Slope rating for front 9</li>
              <li>back_nine_rating - Course rating for back 9</li>
              <li>back_nine_slope - Slope rating for back 9</li>
              <li>eighteen_hole_rating - Overall 18-hole course rating</li>
              <li>eighteen_hole_slope - Overall 18-hole slope rating</li>
              <li>par_front - Par for front 9 (usually 36)</li>
              <li>par_back - Par for back 9 (usually 36)</li>
              <li>par_total - Total par (usually 72)</li>
            </ul>
            <Typography variant="body2" sx={{ mt: 1 }}>
              <strong>Note:</strong> Each CSV row will create 3 tee records:
              <ul style={{ margin: '4px 0', paddingLeft: '20px' }}>
                <li><strong>"Blue"</strong> - 18-hole tee with overall rating/slope</li>
                <li><strong>"Blue.front"</strong> - Front 9 specific rating/slope</li>
                <li><strong>"Blue.back"</strong> - Back 9 specific rating/slope</li>
              </ul>
              This provides maximum flexibility for both 9-hole and 18-hole handicap calculations.
            </Typography>
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
};
